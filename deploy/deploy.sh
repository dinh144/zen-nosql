#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
stack=zen-demo
export AWS_DEFAULT_REGION=ap-southeast-1 AWS_REGION=ap-southeast-1 AWS_PAGER=
[[ ${1:-} == '' || ${1:-} == --infra-only ]] || { echo "Usage: deploy/deploy.sh [--infra-only]" >&2; exit 2; }
: "${ZEN_BUDGET_EMAIL:?Set the budget email}" "${ZEN_SSH_KEY_NAME:?Set the existing Lightsail key pair name}" "${ZEN_SSH_CIDR:?Set your public IPv4 with /32}"
if [[ ${1:-} != --infra-only ]]; then
    : "${ZEN_SSH_KEY:?Set the private SSH key path}" "${ZEN_ENV:?Set the masked dotenv file path}" "${ZEN_ADC:?Set the Google ADC file path}"
    python3 deploy/runtime-config.py upload "$stack" "$ZEN_ENV" "$ZEN_ADC" >/dev/null
fi

aws cloudformation deploy --stack-name "$stack" --template-file deploy/lightsail.yaml \
    --no-fail-on-empty-changeset --tags ZenDemo="$stack" \
    --parameter-overrides "BudgetEmail=$ZEN_BUDGET_EMAIL" "SshKeyName=$ZEN_SSH_KEY_NAME" "SshCidr=$ZEN_SSH_CIDR"
ip=$(aws cloudformation describe-stacks --stack-name "$stack" \
    --query "Stacks[0].Outputs[?OutputKey=='StaticIp'].OutputValue | [0]" --output text)
[[ $ip =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]
host="$ip.sslip.io"
printf 'Origin https://%s\nWebhook https://%s/stripe/webhook\n' "$host" "$host"
[[ ${1:-} != --infra-only ]] || exit 0

known_hosts=$(mktemp)
trap 'rm -f "$known_hosts"' EXIT
# Pin SSH to public host keys reported by the authenticated Lightsail API.
for ((attempt=1; attempt<=30; attempt++)); do
    if aws lightsail get-instance-access-details --instance-name "$stack" --protocol ssh \
        --query 'accessDetails.hostKeys' --output json |
        jq -er --arg ip "$ip" '
          .[] | select(.publicKey | strings | length > 0) |
          $ip + " " + (if (.publicKey | contains(" ")) then .publicKey
                       else .algorithm + " " + .publicKey end)
        ' > "$known_hosts"; then
        break
    fi
    sleep 4
done
# shortcut: Lightsail returned no host keys on 20 Dec, so fall back to ssh-keyscan (trust on first use); drop once the API reports keys.
[[ -s $known_hosts ]] || ssh-keyscan -t ed25519 "$ip" 2>/dev/null > "$known_hosts" || true
[[ -s $known_hosts ]]
ssh_args=(-i "$ZEN_SSH_KEY" -o BatchMode=yes -o ConnectTimeout=8 -o IdentitiesOnly=yes
    -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$known_hosts" -o GlobalKnownHostsFile=/dev/null "ubuntu@$ip")
commit=$(git rev-parse --verify "${ZEN_REF:-HEAD}^{commit}")
release="/opt/zen/$commit"
ssh "${ssh_args[@]}" "sudo cloud-init status --wait && sudo install -d -m 755 '$release'"
git archive "$commit" | ssh "${ssh_args[@]}" "sudo tar -x -C '$release'"
# shortcut: AWS CLI 2.44 rejects file:///dev/stdin as invalid JSON, so pass a private temp file and remove it.
param=$(mktemp); chmod 600 "$param"
python3 deploy/runtime-config.py upload "$stack" "$ZEN_ENV" "$ZEN_ADC" > "$param"
aws ssm put-parameter --cli-input-json "file://$param" >/dev/null; rm -f "$param"
aws ssm get-parameter --with-decryption --name "/$stack/config" \
    --query Parameter.Value --output text |
    ssh "${ssh_args[@]}" "sudo '$release/deploy/bootstrap.sh' '$host'"

for ((attempt=1; attempt<=30; attempt++)); do
    if [[ $(curl -fsS -o /dev/null -w '%{http_code}' --max-time 8 "https://$host/") == 200 ]]; then
        printf 'Ready at https://%s\n' "$host"
        exit 0
    fi
    sleep 4
done
echo 'Public HTTPS did not become ready. See docs/deploy.md.' >&2
exit 1
