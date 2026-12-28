#!/usr/bin/env bash
# Lista kontrolna E2E z PLAN.md. Uzycie: bin/e2e.sh <BASE>
# Po fazie 2: RESOLVE=patron.xlap.pl:443:10.0.10.200 bin/e2e.sh https://patron.xlap.pl
set -euo pipefail
export BASE="${1:?Uzycie: bin/e2e.sh <BASE>}"
source "$(dirname "$0")/lib.sh"
FIX="$(dirname "$0")/../fixtures"
ok=0
trap '[ "$ok" = 1 ] || { echo "FAIL (krok: ${STEP:-?})"; e2e_cleanup >/dev/null 2>&1 || true; }' EXIT
pass() { echo "PASS $STEP"; }

STEP="0 konto testowe"; e2e_user_create; pass
STEP="1 logowanie"; e2e_login; pass
STEP="1b klucz Gemini konta testowego"; e2e_gemini_key; pass
STEP="2 profil"; body="$(api GET /user/profile)"; [ "$(last_code)" = 200 ]; grep -q '"apiKeyStatus"' <<<"$body"; pass
STEP="3a czat z Flashem"; f="$(e2e_chat "Odpowiedz jednym slowem: OK" gemini-3-flash-preview)"; [ -s "$f" ]; pass
STEP="3b czat bez pola model trafia na model z llm.json"; e2e_chat "Odpowiedz jednym slowem: OK" >/dev/null
m="$(sql "select payload->>'model' from public.audit_log where event_type='llm_route' and actor_user_id='$E2E_UID' order by id desc limit 1")"
[ "$m" = "${E2E_EXPECT_MODEL:-gemini-3-flash-preview}" ]; pass
STEP="4 upload docx"; DOC="$(e2e_upload "$FIX/umowa.docx")"; pass
STEP="5 url i pobranie"; url="$(api GET "/single-documents/$DOC/url" | jq -r .url)"
# Presigned S3 URL carries the internal MinIO host; download goes through the
# gateway /patron/* route; signed Host is the public origin (R2_PUBLIC_ENDPOINT_URL).
url="$(sed -E "s#^https?://[^/]+#$BASE#" <<<"$url")"; [[ "$url" == "$BASE/patron/"* ]]
hdr="$(_curl -o "$E2E_OUT/download.body" -D - "$url")"; echo "download: $(head -n1 <<<"$hdr") $(head -c 300 "$E2E_OUT/download.body" | tr -cd "[:print:]")"; grep -q '^HTTP/[0-9.]* 200' <<<"$hdr"; grep -qi '^content-disposition:' <<<"$hdr"; pass
STEP="5b czat czyta PDF (pdf.js)"; PDF="$(e2e_upload "$FIX/umowa.pdf")"
f="$(e2e_chat "Ile wynosi miesieczny czynsz wedlug zalaczonej umowy? Podaj sama kwote." "" "$PDF" umowa.pdf)"
echo "pdf chat: $(e2e_sse_text "$f" | head -c 200)"; ! grep -q "could not be read" "$f" || false; e2e_sse_text "$f" | tr -dc '0-9' | grep -q "4200"; pass
STEP="6 przeglad tabelaryczny 1x1"
sleep 65 # Gemini free-tier per-minute quota spacing
RID="$(e2e_tabular "$DOC" '[{"index":0,"name":"Strony","prompt":"Wymien strony umowy."}]')" || { sleep 65; RID="$(e2e_tabular "$DOC" '[{"index":0,"name":"Strony","prompt":"Wymien strony umowy."}]')"; }
[ "$(jq -r '.cells[0].status' "$E2E_OUT/review-$RID.json")" = done ] || { sleep 65; RID="$(e2e_tabular "$DOC" '[{"index":0,"name":"Strony","prompt":"Wymien strony umowy."}]')"; [ "$(jq -r '.cells[0].status' "$E2E_OUT/review-$RID.json")" = done ]; }
pass
STEP="7 sprzatanie"; e2e_cleanup; pass
ok=1; echo "E2E OK"
