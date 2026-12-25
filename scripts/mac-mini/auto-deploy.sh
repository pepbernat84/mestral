#!/bin/bash
# scripts/mac-mini/auto-deploy.sh
#
# Publica sola al Mac mini la darrera versió de Mestral que ha passat les proves.
# La crida launchd cada nit (vegeu install-auto-deploy.sh i DESPLEGAMENT.md).
#
# Prudència, per ordre:
#  1. Només publica la branca «desplegable», que GitHub mou fins a un commit de
#     main NOMÉS quan totes les proves d'aquell commit han passat en verd.
#  2. No fa res si hi ha canvis locals al Mac mini o si no és a la branca main.
#  3. Mai torna enrere en la història (només avança).
#  4. Després de publicar comprova que la web respon amb la versió nova. Si no,
#     torna a la versió que hi havia, l'apunta com a dolenta (no la tornarà a
#     provar) i avisa amb una notificació.
#  5. Només és dolenta si la culpa és seva: si Docker no està en marxa, si no es pot
#     construir la imatge (sense xarxa) o si la web ja no responia abans, es torna a
#     provar una altra nit.
# Tot queda a ~/Library/Logs/mestral-auto-deploy.log.
#
# Variables per provar-lo fora del Mac mini: MESTRAL_REPO, MESTRAL_URL,
# MESTRAL_STATE_DIR, MESTRAL_HEALTH_TRIES, MESTRAL_HEALTH_WAIT.

set -u

# git pot reescriure aquest mateix fitxer a mitja execució: es fa córrer una còpia
if [ -z "${MESTRAL_AD_COPY:-}" ]; then
  copy="$(mktemp -t mestral-auto-deploy.XXXXXX)"
  cp "$0" "$copy"
  MESTRAL_AD_COPY="$copy" exec /bin/bash "$copy" "$@"
fi
trap 'rm -f "$MESTRAL_AD_COPY"' EXIT

REPO="${MESTRAL_REPO:-$HOME/Projectes/mestral}"
URL="${MESTRAL_URL:-https://mestral.online}"
STATE_DIR="${MESTRAL_STATE_DIR:-$HOME/Library/Application Support/mestral-auto-deploy}"
HEALTH_TRIES="${MESTRAL_HEALTH_TRIES:-24}"
HEALTH_WAIT="${MESTRAL_HEALTH_WAIT:-5}"
BRANCH_TESTED="desplegable"
export PATH="$PATH:/usr/local/bin:/opt/homebrew/bin:$HOME/.orbstack/bin"   # launchd només dona /usr/bin:/bin:/usr/sbin:/sbin

mkdir -p "$STATE_DIR"
SKIP_FILE="$STATE_DIR/versions-dolentes.txt"
BUILD_FAILS="$STATE_DIR/no-construides.txt"
touch "$SKIP_FILE" "$BUILD_FAILS"

log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*"; }
notify() {
  command -v osascript >/dev/null 2>&1 && osascript -e "display notification \"$1\" with title \"Mestral\"" >/dev/null 2>&1 || true
}

# Una sola execució alhora. Un cadenat de fa hores és d'una execució que es va tallar (el
# Mac es va apagar a mitges): si no es treu, no es torna a publicar mai més, i sense avisar
LOCK="$STATE_DIR/lock"
if [ -d "$LOCK" ] && [ -n "$(find "$LOCK" -maxdepth 0 -mmin +120 2>/dev/null)" ]; then
  log "Trec el cadenat d'una publicació anterior que es va tallar."
  rmdir "$LOCK" 2>/dev/null
fi
if ! mkdir "$LOCK" 2>/dev/null; then
  log "Ja hi ha una publicació en marxa: no faig res."
  exit 0
fi
trap 'rm -f "$MESTRAL_AD_COPY"; rmdir "$LOCK" 2>/dev/null' EXIT

cd "$REPO" || { log "ERROR: no trobo el projecte a $REPO"; notify "No s'ha pogut publicar: no trobo el projecte."; exit 1; }

if ! git fetch -q origin main "$BRANCH_TESTED" 2>"$STATE_DIR/fetch.err"; then
  log "No s'ha pogut consultar GitHub: $(tr '\n' ' ' < "$STATE_DIR/fetch.err")"
  exit 0   # sense xarxa: ja es provarà demà
fi

current="$(git rev-parse HEAD)"
target="$(git rev-parse "origin/$BRANCH_TESTED" 2>/dev/null)" || { log "Encara no hi ha cap versió marcada com a desplegable."; exit 0; }

if [ "$current" = "$target" ]; then
  log "Res de nou (ja és a ${current:0:7})."
  exit 0
fi
if grep -qx "$target" "$SKIP_FILE"; then
  log "La versió ${target:0:7} ja va fallar una altra nit: no la torno a provar."
  exit 0
fi
if [ "$(git symbolic-ref --short -q HEAD)" != "main" ]; then
  log "El projecte no és a la branca main: no toco res."
  notify "No s'ha publicat: el projecte del Mac mini no és a la branca main."
  exit 0
fi
if ! git diff --quiet || ! git diff --cached --quiet; then
  log "Hi ha canvis locals al Mac mini: no toco res. $(git status --short | tr '\n' ' ')"
  notify "No s'ha publicat: hi ha canvis locals al projecte del Mac mini."
  exit 0
fi
if ! git merge-base --is-ancestor "$current" "$target"; then
  log "La versió provada (${target:0:7}) no ve després de la que hi ha (${current:0:7}): no toco res."
  exit 0
fi

if ! docker info >/dev/null 2>&1; then
  log "Docker (OrbStack) no està en marxa: no puc publicar ${target:0:7}. Es tornarà a provar la propera nit."
  notify "No s'ha publicat: OrbStack no està en marxa al Mac mini."
  exit 0
fi

caddy_changed=0
git diff --quiet "$current" "$target" -- Caddyfile || caddy_changed=1

was_up=0
curl -fsS -o /dev/null --max-time 20 "$URL/" 2>/dev/null && was_up=1

expected_cache() { sed -n "s/^const CACHE_NAME = '\(.*\)';/\1/p" public/sw.js | head -1; }

healthy() {
  local want="$1" i body
  for ((i = 1; i <= HEALTH_TRIES; i++)); do
    body="$(curl -fsS --max-time 20 "$URL/sw.js?comprovacio=$(date +%s)" 2>/dev/null || true)"
    if echo "$body" | grep -q "const CACHE_NAME = '$want'" \
      && curl -fsS -o /dev/null --max-time 20 "$URL/" \
      && curl -fsS -o /dev/null --max-time 20 "$URL/info"; then
      return 0
    fi
    sleep "$HEALTH_WAIT"
  done
  return 1
}

deploy() {
  docker compose up -d --build || return 1
  if [ "$caddy_changed" = 1 ]; then
    docker compose up -d --force-recreate caddy || return 1
    docker compose exec -T caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile || return 1
  fi
}

log "Publicant ${current:0:7} → ${target:0:7}: $(git log --format=%s -1 "$target")"
git merge -q --ff-only "$target" || { log "ERROR: no s'ha pogut avançar a ${target:0:7}."; exit 1; }
want="$(expected_cache)"

# Primer la imatge: mentre no hi és, la web continua amb la versió d'abans
if ! docker compose build; then
  git reset -q --hard "$current"
  echo "$target" >> "$BUILD_FAILS"
  if [ "$(grep -cx "$target" "$BUILD_FAILS")" -ge 3 ]; then
    echo "$target" >> "$SKIP_FILE"
    log "ERROR: la versió ${target:0:7} no s'ha pogut construir tres nits seguides: no la torno a provar."
    notify "La versió nova no es pot construir. Mira el registre."
  else
    log "No s'ha pogut construir la versió ${target:0:7} (potser no hi ha xarxa). La web continua amb ${current:0:7}; es tornarà a provar."
  fi
  exit 1
fi

if deploy && healthy "$want"; then
  log "Publicat ${target:0:7} ($want)."
  docker image prune -f >/dev/null 2>&1 || true
  exit 0
fi

# Alguna cosa ha fallat: tornar a la versió que hi havia
log "ERROR: la versió ${target:0:7} no s'ha pogut publicar o la web no respon bé. Tornant a ${current:0:7}."
if [ "$was_up" = 1 ]; then
  echo "$target" >> "$SKIP_FILE"
else
  log "(La web ja no responia abans de publicar: no apunto la versió com a dolenta.)"
fi
git reset -q --hard "$current"
if deploy && healthy "$(expected_cache)"; then
  log "Recuperat: la web torna a ser a ${current:0:7}."
  notify "La versió nova no ha funcionat i s'ha tornat a l'anterior. Mira el registre."
else
  log "ERROR GREU: tampoc respon la versió anterior. Cal mirar-ho a mà."
  notify "ATENCIÓ: la web no respon. Cal mirar-ho al Mac mini."
fi
exit 1
