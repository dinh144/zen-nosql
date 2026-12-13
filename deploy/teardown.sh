#!/usr/bin/env bash
set -euo pipefail
export AWS_DEFAULT_REGION=ap-southeast-1 AWS_REGION=ap-southeast-1 AWS_PAGER=
stack=zen-demo
account=$(aws sts get-caller-identity --query Account --output text)
[[ $account =~ ^[0-9]{12}$ ]]
# Extra standalone items created for this demo must use the reserved zen-demo- prefix.
inventory() {
    aws lightsail "$1" --query "$2[?starts_with(name, 'zen-demo-') || $3].name" --output json
}
instance_snapshots=$(inventory get-instance-snapshots instanceSnapshots "fromInstanceName=='$stack'")
disk_snapshots=$(inventory get-disk-snapshots diskSnapshots "starts_with(fromDiskName || '', 'zen-demo-')")
disks=$(inventory get-disks disks "attachedTo=='$stack'")
parameters=$(aws ssm describe-parameters --parameter-filters "Key=Path,Option=Recursive,Values=/$stack" \
    --query 'Parameters[].Name' --output json)
printf 'Account %s, region %s\nStack %s (instance and root disk, static IPv4, budget)\n' "$account" "$AWS_REGION" "$stack"
printf 'Instance snapshots %s\nDisk snapshots %s\nAdditional disks %s\nSSM parameters %s\n' \
    "$instance_snapshots" "$disk_snapshots" "$disks" "$parameters"
read -r -p 'Delete these demo resources? [y/N] ' answer
[[ $answer == y || $answer == Y ]] || exit 0
aws cloudformation delete-stack --stack-name "$stack"
aws cloudformation wait stack-delete-complete --stack-name "$stack"
while IFS= read -r name; do aws lightsail delete-instance-snapshot --instance-snapshot-name "$name"; done < <(jq -r '.[]' <<<"$instance_snapshots")
while IFS= read -r name; do aws lightsail delete-disk-snapshot --disk-snapshot-name "$name"; done < <(jq -r '.[]' <<<"$disk_snapshots")
while IFS= read -r name; do aws lightsail delete-disk --disk-name "$name"; done < <(jq -r '.[]' <<<"$disks")
while IFS= read -r name; do aws ssm delete-parameter --name "$name"; done < <(jq -r '.[]' <<<"$parameters")
echo 'Demo stack deleted and listed cleanup requests submitted.'
