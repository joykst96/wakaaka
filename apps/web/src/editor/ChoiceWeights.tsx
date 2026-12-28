// 선택지 보기 가중치 입력 패널 (편집기 보조). 항목 텍스트의 선택지마다 보기별 가중치 칸과 뽑힐 확률을 보여 주고,
// 고치면 `3*` 표기를 대신 써 준다(lib/choices.ts). 표기를 외우지 않아도 된다.

import { useState } from "react";
import { choicePercents, listChoices, parseWeightInput, setChoiceWeights } from "../lib/choices.ts";
import { depthClass } from "./cm.ts";
import { StaticText } from "./StaticText.tsx";
import { TAG_HOVER_DELAY_EDITOR } from "./tags.ts";
import { M } from "../i18n/index.ts";

export function ChoiceWeights({ text, onChange, onClose }: { text: string; onChange(text: string): void; onClose(): void }) {
  const choices = listChoices(text);
  // 입력 중인 칸의 글자(틀린 값도 보이게). 키: "선택지번호:보기번호"
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [warn, setWarn] = useState<string | null>(null);

  if (choices.length === 0) {
    return (
      <div className="choice-weights" role="group" aria-label={M.choices.label}>
        <p className="text-muted">{M.choices.none}</p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          {M.common.close}
        </button>
      </div>
    );
  }

  const apply = (ci: number, ai: number, value: string) => {
    const key = `${ci}:${ai}`;
    setDrafts((d) => ({ ...d, [key]: value }));
    const v = parseWeightInput(value);
    if (v === null) return setWarn(M.choices.weightRule);
    const c = choices[ci]!;
    const ws = c.alts.map((a, i) => (i === ai ? v : a.weight));
    if (choicePercents(ws) === null) return setWarn(M.choices.allZero);
    setWarn(null);
    onChange(setChoiceWeights(text, c, ws));
  };

  return (
    <div className="choice-weights" role="group" aria-label={M.choices.label}>
      {choices.map((c) => {
        const pct = choicePercents(c.alts.map((a) => a.weight));
        return (
          <div key={c.index} className="choice-weights-choice">
            <span className={`choice-weights-title syn-${depthClass(c.depth)}`}>
              {M.choices.choice(c.index + 1, c.depth)}
            </span>
            <table className="choice-weights-table">
              <tbody>
                {c.alts.map((a, ai) => {
                  const key = `${c.index}:${ai}`;
                  return (
                    <tr key={ai}>
                      <td className="choice-weights-alt">
                        <StaticText text={a.raw} placeholder={M.choices.emptyAlt} tagDelay={TAG_HOVER_DELAY_EDITOR} />
                      </td>
                      <td>
                        <input
                          className="input input-sm choice-weights-input"
                          inputMode="numeric"
                          placeholder="1"
                          aria-label={M.choices.altWeight(c.index + 1, ai + 1)}
                          value={drafts[key] ?? (a.weight === undefined ? "" : String(a.weight))}
                          onChange={(e) => apply(c.index, ai, e.target.value)}
                          onBlur={() => setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k !== key)))}
                        />
                      </td>
                      <td className="choice-weights-pct">{pct ? `${pct[ai]!.toFixed(pct[ai]! < 10 ? 1 : 0)}%` : "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}
      {warn && <p className="text-warning">{warn}</p>}
      <div className="choice-weights-actions">
        <span className="text-muted">
          {M.choices.help((s) => <code>{s}</code>)}
        </span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          {M.common.close}
        </button>
      </div>
    </div>
  );
}
