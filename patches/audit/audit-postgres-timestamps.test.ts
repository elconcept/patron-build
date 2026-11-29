import { describe, expect, it } from "vitest";
import { computeAuditHash, GENESIS_HASH } from "./audit";
import { verifyAuditChain, type ChainRow } from "./audit-chain-verify";

function row(id: number, parent?: ChainRow, payload: Record<string, unknown> = { synthetic: true }, type = "ring_policy.decision"): ChainRow {
    const base = { id, ts: `2026-11-29T10:00:0${id}.123Z`, event_type: type,
        actor_user_id: "synthetic-actor", chat_id: null, document_id: null,
        payload, prev_hash: parent?.hash ?? GENESIS_HASH };
    return { ...base, hash: computeAuditHash(base) };
}
const postgres = (r: ChainRow): ChainRow => ({ ...r, ts: r.ts.replace("Z", "+00:00") });
const options = { guardAfterId: null, fkCascadePossible: true };

describe("audit chain after a Postgres timestamptz round trip", () => {
    it("accepts the original hash for the same instant without rewriting any row", () => {
        const first = row(1), second = row(2, first);
        const rows = [first, second].map(postgres), before = JSON.stringify(rows);
        expect(verifyAuditChain(rows, options)).toMatchObject({ verdict: "ok", findings: [], rows: 2, mainChain: 2 });
        expect(JSON.stringify(rows)).toBe(before);
    });

    it("also accepts an equivalent nonzero UTC offset", () => {
        const original = row(1);
        const transported = { ...original, ts: "2026-11-29T12:00:01.123+02:00" };
        expect(verifyAuditChain([transported], options).verdict).toBe("ok");
    });

    it("accepts zero-padded microseconds but rejects a changed sub-millisecond instant", () => {
        const original = row(1);
        expect(verifyAuditChain([{ ...original, ts: "2026-11-29T10:00:01.123000+00:00" }], options).verdict).toBe("ok");
        expect(verifyAuditChain([{ ...original, ts: "2026-11-29T10:00:01.123001+00:00" }], options).verdict).toBe("blokada");
        expect(verifyAuditChain([{ ...original, ts: "2026-11-29T12:00:01.123001+02:00" }], options).verdict).toBe("blokada");
        const originallyHashedMicroseconds = { ...original, ts: "2026-11-29T10:00:01.123001+00:00" };
        originallyHashedMicroseconds.hash = computeAuditHash(originallyHashedMicroseconds);
        expect(verifyAuditChain([originallyHashedMicroseconds], options).verdict).toBe("ok");
    });

    it("still blocks a modified payload and an actually different instant", () => {
        const transported = postgres(row(1));
        expect(verifyAuditChain([{ ...transported, payload: { synthetic: false } }], options).verdict).toBe("blokada");
        expect(verifyAuditChain([{ ...transported, ts: "2026-11-29T10:00:01.124+00:00" }], options).verdict).toBe("blokada");
    });

    it("verifies a declared post-anonymization hash using the same timestamp transport rule", () => {
        const original = row(1);
        const anonymized = { ...original, actor_user_id: null };
        const declaration = row(2, original, {
            reason: "rodo_art_17_anonymization", field: "actor_user_id",
            affected_count: 1, first_id: 1, last_id: 1, affected_ids: [1],
            affected_ids_truncated: false, affected_hashes_after: [computeAuditHash(anonymized)],
        }, "audit.chain.legal_break");
        const rows = [anonymized, declaration].map(postgres);
        const report = verifyAuditChain(rows, options);
        expect(report.verdict).toBe("uwagi");
        expect(report.findings.map(f => f.kind)).toEqual(["hash_mismatch_legal_break"]);
        rows[0] = { ...rows[0], payload: { modifiedAfterDeclaration: true } };
        expect(verifyAuditChain(rows, options).verdict).toBe("blokada");
    });
});
