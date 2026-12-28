// 내보내기 (DESIGN 11절 오른쪽 패널): 드롭다운(Impact Pack[기본], NovelAI, 와카아카)과 복사 버튼.
// 지금 보이는 내용(저장 안 한 것 포함)을 쓴다. Impact Pack은 core toImpactPrompt, NovelAI는 toNaiPrompt(API /api/w/{id}/export와 같은 함수),
// 와카아카는 텍스트 보기 형식. 모든 형식에서 주석 항목은 빼고 내보낸다(Impact Pack과 NovelAI는 변환기가 뺀다). 변환 경고는 복사하면서 보여 준다(사용자 결정: 경고 후 그대로 복사).

import { toImpactPrompt, toNaiPrompt, type ImpactWarningCode, type NaiWarningCode } from "@wakaaka/core";
import { useState } from "react";
import { getMeta } from "../app/cache.ts";
import { useToast } from "../components/Toast.tsx";
import { loadFlag, saveFlag } from "../lib/drafts.ts";
import type { EditItem } from "../lib/editdoc.ts";
import type { BundleLike } from "../lib/preview.ts";
import { itemsToExportText } from "../lib/textview.ts";
import { formatNumber, M } from "../i18n/index.ts";

type Format = "impact" | "nai" | "wakaaka";
/** 변환 경고 한 줄. 글은 형식마다 다르다 */
interface Warning {
  text: string;
  hash: string;
  wildcard: string | null;
  item?: string;
}

const NAI_WARNING_TEXT: Record<NaiWarningCode, string> = M.export.naiWarnings;

const IMPACT_WARNING_TEXT: Record<ImpactWarningCode, string> = M.export.impactWarnings;

export interface ExportPanelProps {
  bundle: BundleLike | null;
  /** 전개 전에 막힌 이유(이름 참조를 못 바꿈 등) */
  blocked?: string | null;
  items: readonly EditItem[];
  selfId?: string;
  selfName: string;
}

export function ExportPanel({ bundle, blocked, items, selfId, selfName }: ExportPanelProps) {
  const [format, setFormat] = useState<Format>(() => (loadFlag("export-wakaaka") ? "wakaaka" : loadFlag("export-nai") ? "nai" : "impact"));
  // 복사 결과는 토스트로 알린다. 변환 경고 목록은 읽고 고칠 수 있게 패널에 남긴다(사용자 결정 2026-11-09)
  const toast = useToast();
  const [warnings, setWarnings] = useState<Warning[]>([]);

  const where = (w: Warning) => {
    const name = w.wildcard === null || w.wildcard === selfId ? selfName || M.common.thisWildcard : (getMeta(w.wildcard)?.name ?? bundle?.docs[w.hash]?.name ?? w.wildcard);
    return w.item ? M.common.itemOf(name, w.item) : name;
  };

  const copy = async () => {
    setWarnings([]);
    const fail = (text: string) => toast({ kind: "error", text });
    let text: string;
    let found: Warning[] = [];
    if (format === "wakaaka") {
      text = itemsToExportText(items); // 주석 항목은 빼고 내보낸다(DESIGN 3절 "주석 항목")
    } else {
      if (blocked) return fail(blocked);
      if (!bundle) return fail(M.export.notReady);
      const root = selfId ? { rootWildcard: selfId } : {};
      const r = format === "nai" ? toNaiPrompt(bundle, root) : toImpactPrompt(bundle, root);
      if (!r.ok) return fail(M.export.failed(r.error.code));
      text = r.text;
      const texts: Record<string, string> = format === "nai" ? NAI_WARNING_TEXT : IMPACT_WARNING_TEXT;
      found = r.warnings.map((w) => ({ ...w, text: texts[w.code]! }));
      setWarnings(found);
    }
    try {
      await navigator.clipboard.writeText(text);
      const done = M.export.copied[format](formatNumber(text.length));
      toast(found.length > 0 ? { kind: "warning", text: M.export.copiedWithWarnings(done, found.length) } : { kind: "success", text: done });
    } catch {
      fail(M.common.clipboardBlocked);
    }
  };

  return (
    <section className="panel export" aria-label={M.export.title}>
      <h2 className="panel-title">{M.export.title}</h2>
      <div className="export-row">
        <select
          className="input input-sm"
          aria-label={M.export.format}
          value={format}
          onChange={(e) => {
            const f = e.target.value as Format;
            setFormat(f);
            saveFlag("export-wakaaka", f === "wakaaka");
            saveFlag("export-nai", f === "nai");
            setWarnings([]);
          }}
        >
          <option value="impact">Impact Pack</option>
          <option value="nai">NovelAI</option>
          <option value="wakaaka">{M.common.appName}</option>
        </select>
        <button type="button" className="btn btn-sm" onClick={() => void copy()}>
          {M.export.copy}
        </button>
      </div>
      <p className="text-muted export-help">{M.export.help[format]}</p>
      {warnings.length > 0 && (
        <ul className="export-warnings" aria-label={M.export.warningsLabel}>
          {warnings.map((w, i) => (
            <li key={i} className="text-warning">
              {w.text} <span className="text-muted">({where(w)})</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
