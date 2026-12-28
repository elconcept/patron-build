# Biblioteka testow E2E Patrona. Uzycie:
#   export BASE=http://10.0.10.200:3000              # albo https://patron.xlap.pl
#   export RESOLVE=patron.xlap.pl:443:10.0.10.200    # opcjonalnie (curl --resolve)
#   export CURL_INSECURE=1                           # opcjonalnie (-k, tylko certyfikat testowy)
#   source ~/docker/stack/bin/lib.sh
# Nigdy nie wypisuje kluczy, hasla ani tokenu.

E2E_EMAIL="e2e@xlap.invalid"
E2E_OUT="${E2E_OUT:-$HOME/docker/stack/e2e/out/$(date +%Y%m%d-%H%M%S)}"
mkdir -p "$E2E_OUT"

# Jawny plik konfiguracji testowej (E2E_CONFIG_FILE) ma pierwszenstwo;
# stara sciezka NAS zostaje tylko jako fallback dla recznych uruchomien.
E2E_CONFIG_FILE="${E2E_CONFIG_FILE:-$HOME/docker/patron/.env.docker}"
_envval() { sed -n "s/^$1=//p" "$E2E_CONFIG_FILE" | head -n1; }
# Klucz Gemini dla konta testowego, gdy backend nie ma GEMINI_API_KEY z env (plik 600).
E2E_GEMINI_KEY_FILE="${E2E_GEMINI_KEY_FILE:-$HOME/docker/stack/secrets/gemini_api_key}"
ANON_KEY="$(_envval NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY)"
SERVICE_KEY="$(_envval SUPABASE_SECRET_KEY)"

_curl() {
    local extra=()
    [ -n "${RESOLVE:-}" ] && extra+=(--resolve "$RESOLVE")
    [ "${CURL_INSECURE:-0}" = 1 ] && extra+=(-k)
    curl -sS "${extra[@]}" "$@"
}

sql() { docker exec -i "${E2E_DB_CONTAINER:-supabase-db}" psql -U supabase_admin -d postgres -tA -v ON_ERROR_STOP=1 -c "$1"; }

# admin METODA SCIEZKA [JSON] -> body (GoTrue Admin API)
admin() {
    local args=(-X "$1" "$BASE/auth/v1/admin$2" -H "apikey: $SERVICE_KEY" -H "Authorization: Bearer $SERVICE_KEY" -H "Content-Type: application/json")
    [ -n "${3:-}" ] && args+=(-d "$3")
    _curl "${args[@]}"
}

# api METODA SCIEZKA [argumenty curl...] -> body; kod HTTP: last_code
api() {
    local m="$1" p="$2"; shift 2
    _curl -X "$m" "$BASE/backend$p" -H "Authorization: Bearer $E2E_TOKEN" -o "$E2E_OUT/last_body" -w '%{http_code}' "$@" > "$E2E_OUT/last_code"
    cat "$E2E_OUT/last_body"
}
last_code() { cat "$E2E_OUT/last_code"; }

e2e_user_create() {
    local old
    old="$(sql "select id from auth.users where email='$E2E_EMAIL'")"
    [ -n "$old" ] && admin DELETE "/users/$old" >/dev/null
    E2E_PASS="$(set +o pipefail; LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c 24)"
    E2E_UID="$(admin POST /users "$(jq -nc --arg e "$E2E_EMAIL" --arg p "$E2E_PASS" '{email:$e,password:$p,email_confirm:true}')" | jq -r '.id // empty')"
    [[ "$E2E_UID" =~ ^[0-9a-f-]{36}$ ]] || { echo "e2e_user_create: brak id uzytkownika" >&2; return 1; }
}

e2e_login() {
    local code
    code="$(_curl -X POST "$BASE/auth/v1/token?grant_type=password" -H "apikey: $ANON_KEY" -H "Content-Type: application/json" \
        -d "$(jq -nc --arg e "$E2E_EMAIL" --arg p "$E2E_PASS" '{email:$e,password:$p}')" -o "$E2E_OUT/login.json" -w '%{http_code}')"
    E2E_TOKEN="$(jq -r '.access_token // empty' "$E2E_OUT/login.json")"
    rm -f "$E2E_OUT/login.json"
    [ "$code" = 200 ] && [ -n "$E2E_TOKEN" ]
}

# e2e_gemini_key: konto testowe musi miec klucz Gemini (Flash to domyslny model
# czatu, tytulow i przegladu). Klucze sa per uzytkownik, wiec swieze konto bez
# GEMINI_API_KEY w env nie ma zadnego - wtedy wpisuje klucz z E2E_GEMINI_KEY_FILE.
# Bez klucza nic z krokow 3 i 6 nie przejdzie, wiec lepiej zatrzymac sie tu.
e2e_gemini_key() {
    [ "$(api GET /user/api-keys | jq -r .gemini)" = true ] && return 0
    [ -s "$E2E_GEMINI_KEY_FILE" ] || {
        echo "e2e_gemini_key: brak klucza Gemini (GEMINI_API_KEY w .env.docker puste, brak pliku $E2E_GEMINI_KEY_FILE)" >&2
        return 1
    }
    jq -nc --rawfile k "$E2E_GEMINI_KEY_FILE" '{api_key: ($k | gsub("^\\s+|\\s+$"; ""))}' \
        | api PUT /user/api-keys/gemini -H 'Content-Type: application/json' --data-binary @- \
        | jq -e '.gemini == true' >/dev/null || { echo "e2e_gemini_key: zapis klucza: HTTP $(last_code)" >&2; return 1; }
}

# e2e_upload PLIK -> id dokumentu; wymaga HTTP 201
e2e_upload() {
    local body
    body="$(api POST /single-documents -F "file=@$1")"
    [ "$(last_code)" = 201 ] || { echo "upload: HTTP $(last_code)" >&2; return 1; }
    jq -r '.id' <<<"$body"
}

# e2e_chat TRESC [MODEL] [DOC_ID] [NAZWA_PLIKU] -> sciezka pliku SSE
e2e_chat() {
    local n="$E2E_OUT/chat-$(date +%s%N)" body
    body="$(jq -nc --arg c "$1" --arg m "${2:-}" --arg d "${3:-}" --arg f "${4:-}" '
        {messages: [({role:"user", content:$c} + (if $d != "" then {files:[{filename:$f, document_id:$d}]} else {} end))]}
        + (if $m != "" then {model:$m} else {} end)')"
    _curl -N --max-time 300 -X POST "$BASE/backend/chat" -H "Authorization: Bearer $E2E_TOKEN" \
        -H "Content-Type: application/json" -H "Accept: text/event-stream" -d "$body" -D "$n.headers" -o "$n.sse"
    grep -qi '^content-type: text/event-stream' "$n.headers" && grep -q '^data:' "$n.sse" || return 1
    # Blad generowania tez przychodzi jako SSE (HTTP 200) - to nie jest odpowiedz.
    if sed -n 's/^data: //p' "$n.sse" | jq -Rne '[inputs | fromjson? | select(type=="object" and .type=="error")] | length > 0' >/dev/null; then
        local msg; msg="$(sed -n 's/^data: //p' "$n.sse" | jq -Rr 'fromjson? | select(type=="object" and .type=="error") | .message' | head -n1)"
        # Gemini free-tier per-minute quota (429) is transient in CI: retry.
        if [[ "$msg" == *"429"* && "${E2E_CHAT_ATTEMPT:-1}" -lt 7 ]]; then
            echo "chat: 429 quota, retry ${E2E_CHAT_ATTEMPT:-1}/6 po 120s" >&2; sleep 120
            E2E_CHAT_ATTEMPT=$(( ${E2E_CHAT_ATTEMPT:-1} + 1 )) e2e_chat "$@"; return $?
        fi
        echo "chat: $msg" >&2
        return 1
    fi
    echo "$n.sse"
}

# e2e_sse_text PLIK_SSE -> sklejony tekst odpowiedzi modelu
e2e_sse_text() {
    sed -n 's/^data: //p' "$1" | jq -Rrj 'fromjson? | select(type=="object" and .type != "reasoning_delta") | (.text // .delta // .content // empty) | strings'
    echo
}

# e2e_tabular DOC_ID KOLUMNY_JSON -> id przegladu; czeka, az kazda komorka ma status done albo error
e2e_tabular() {
    local rid st i
    rid="$(api POST /tabular-review -H 'Content-Type: application/json' \
        -d "$(jq -nc --arg d "$1" --argjson c "$2" '{title:"e2e", document_ids:[$d], columns_config:$c}')" | jq -r '.id // empty')"
    { [ "$(last_code)" = 201 ] && [ -n "$rid" ]; } || { echo "tabular create: HTTP $(last_code)" >&2; return 1; }
    st="$(_curl -N --max-time 900 -X POST "$BASE/backend/tabular-review/$rid/generate" -H "Authorization: Bearer $E2E_TOKEN" \
        -H 'Content-Type: application/json' -d '{}' -o "$E2E_OUT/generate-$rid.sse" -w '%{http_code}' || true)"
    # 422 missing_api_key / 403 egress_blocked: generacja nie ruszyla, komorki
    # zostaja pending - nie ma na co czekac.
    [ "$st" = 200 ] || { echo "tabular generate: HTTP $st $(jq -rc '.code // .detail // empty' "$E2E_OUT/generate-$rid.sse" 2>/dev/null)" >&2; return 1; }
    for i in $(seq 120); do
        api GET "/tabular-review/$rid" > "$E2E_OUT/review-$rid.json"
        st="$(jq '[.cells[].status | select(. != "done" and . != "error")] | length' "$E2E_OUT/review-$rid.json")"
        [ "$st" = 0 ] && [ "$(jq '.cells | length' "$E2E_OUT/review-$rid.json")" -gt 0 ] && break
        sleep 5
    done
    echo "$rid"
}

e2e_cleanup() {
    local id
    if [ -n "${E2E_TOKEN:-}" ]; then
        for id in $(api GET /tabular-review | jq -r '(if type=="array" then . else (.reviews // []) end)[].id'); do api DELETE "/tabular-review/$id" >/dev/null; done
        for id in $(api GET /single-documents | jq -r '(if type=="array" then . else (.documents // []) end)[].id'); do api DELETE "/single-documents/$id" >/dev/null; done
        for id in $(api GET /chat | jq -r '(if type=="array" then . else (.chats // []) end)[].id'); do api DELETE "/chat/$id" >/dev/null; done
    fi
    [ -n "${E2E_UID:-}" ] && admin DELETE "/users/$E2E_UID" >/dev/null
    [ "$(sql "select count(*) from auth.users where email='$E2E_EMAIL'")" = 0 ] || return 1
    [ -z "${E2E_UID:-}" ] || [ "$(sql "select count(*) from public.documents where user_id='$E2E_UID'")" = 0 ]
}
