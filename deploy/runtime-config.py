"""Convert masked input to an SSM request or materialize private runtime files."""
import json
import os
import secrets
import sys
from pathlib import Path
from tempfile import NamedTemporaryFile

NAMES = ("ANTHROPIC_API_KEY", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET")
FLAGS = ("ZEN_INLINE_EDITS", "ZEN_TEXT_EDITS", "ZEN_CATALOGUE_QA")
PASSWORDS = ("SEED_BUYER_PASSWORD", "SEED_SELLER_PASSWORD", "SEED_ADMIN_PASSWORD")
VOYAGE_KEY = "VOYAGE_API_KEY"


def read_config(dotenv, adc):
    pairs = dict(line.split("=", 1) for line in Path(dotenv).read_text().splitlines()
                 if line.split("=", 1)[0] in NAMES + FLAGS + (VOYAGE_KEY,) and "=" in line)
    config = {key: pairs.get(key, "") for key in NAMES}
    if pairs.get(VOYAGE_KEY):
        config[VOYAGE_KEY] = pairs[VOYAGE_KEY]
    config.update({key: os.environ.get(key, pairs.get(key, "0")) for key in FLAGS})
    config.update({key: secrets.token_urlsafe(24) for key in PASSWORDS})
    config["adc"] = json.loads(Path(adc).read_text())
    return config


def validate(config):
    voyage = config.get(VOYAGE_KEY, "")
    if not isinstance(voyage, str) or any(char.isspace() or char == "\0" for char in voyage):
        raise ValueError(f"{VOYAGE_KEY} must be a single token")
    for key in FLAGS:
        if config.get(key, "0") not in ("0", "1"):
            raise ValueError(f"{key} must be 0 or 1")
    for name in NAMES:
        if not isinstance(config.get(name), str) or not config[name]:
            raise ValueError(f"{name} is missing")
    if not config["STRIPE_SECRET_KEY"].startswith("sk_test_"):
        raise ValueError("STRIPE_SECRET_KEY must be a Stripe test key")
    if not config["STRIPE_WEBHOOK_SECRET"].startswith("whsec_"):
        raise ValueError("STRIPE_WEBHOOK_SECRET must be a Stripe signing secret")
    passwords = [config.get(key) for key in PASSWORDS]
    if not all(isinstance(p, str) and 10 <= len(p) <= 128 for p in passwords) or len(set(passwords)) != 3:
        raise ValueError("Expected three distinct demo passwords of 10–128 characters")
    if config.get("adc", {}).get("type") not in ("authorized_user", "service_account"):
        raise ValueError("Expected standalone Google ADC JSON")


def prepare(state, config):
    db = state / "mongo"
    for filename in ("key", "admin", "app", "search/password"):
        path = db / filename
        if not path.exists():
            path.write_text(secrets.token_hex(45) if filename == "key" else secrets.token_urlsafe(45))
    voyage = config.get(VOYAGE_KEY, "")
    for filename in ("voyage-query", "voyage-index"):
        path = db / "search" / filename
        if voyage:
            with NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as key_file:
                temporary = Path(key_file.name)
                try:
                    key_file.write(voyage)
                    key_file.close()
                    temporary.replace(path)
                finally:
                    temporary.unlink(missing_ok=True)
        else:
            path.unlink(missing_ok=True)
    uri = f"mongodb://zen:{(db / 'app').read_text()}@mongo:27017/goc?replicaSet=rs0"
    app = {key: config[key] for key in NAMES}
    app["MONGODB_URI"] = uri
    app["ZEN_AUTOEMBED"] = "1" if voyage else "0"
    (state / "flags.env").write_text("".join(f"{key}={config.get(key, '0')}\n" for key in FLAGS))
    (state / "app/app.json").write_text(json.dumps(app))
    (state / "seed.json").write_text(json.dumps({key: config[key] for key in PASSWORDS}))
    (state / "app/adc.json").write_text(json.dumps(config["adc"]))


try:
    mode, destination, *files = sys.argv[1:]
    config = read_config(*files) if files else json.load(sys.stdin)
    validate(config)
    if mode == "upload":
        value = json.dumps(config, separators=(",", ":"))
        if len(value.encode()) > 4096:
            raise ValueError("Configuration exceeds the Standard SecureString 4 KiB limit")
        json.dump({"Name": f"/{destination}/config", "Type": "SecureString",
                   "Value": value, "Overwrite": True}, sys.stdout)
    else:
        prepare(Path(destination), config)
except (KeyError, OSError, TypeError, ValueError) as error:
    sys.exit(str(error) if type(error) is ValueError else "Could not read or prepare deployment secrets")
