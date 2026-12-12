import { useState } from "react";
import type { Run } from "../api";
import { Logs } from "../components/common";
/** 从原快照选择一条志愿，在两栏展示修改及其实际影响。 */
export function Compare({
  r,
  after,
  submit,
}: {
  r: Run;
  after?: Run;
  submit: (value: unknown) => void;
}) {
  const prefs = r.data.preferences;
  const cases = ["S01", "S02"].map((id) =>
    r.demo ? prefs.findIndex((p) => p.student === id && p.batch === 3) : -1,
  );
  const changed = after
    ? prefs.findIndex(
        (p, i) => p.choices.join() !== after.data.preferences[i].choices.join(),
      )
    : -1;
  const [i, set] = useState(
    changed >= 0 ? changed : cases[1] >= 0 ? cases[1] : 0,
  );
  const p = prefs[i];
  const [value, input] = useState(
    after?.data.preferences[i]?.choices.join(",") ??
      (cases[1] === i ? "A,B" : (p?.choices.join(",") ?? "")),
  );
  if (!p) return <p>此运行没有志愿，请先录入志愿。</p>;
  const student = p.student;
  const schools = r.data.schools.filter((s) =>
    r.plans.some((a) => a.school === s.id && a.batch === p.batch),
  );
  return (
    <>
      <p>
        以 #{r.id}{" "}
        为基准，仅修改一名考生一个批次的志愿。分数、计划、控制线和其余志愿保持不变。
      </p>
      {cases.every((n) => n >= 0) && (
        <div className="bar">
          {[
            "案例一 · S01 第三批滑档后第四批录取",
            "案例二 · S02 高分全程滑档",
          ].map((t, j) => (
            <button
              key={t}
              className={i === cases[j] ? "active" : ""}
              onClick={() => {
                set(cases[j]);
                input(j ? "A,B" : "A");
              }}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit({
            student,
            batch: p.batch,
            choices: value.trim().split(/[,，\s]+/),
          });
        }}
      >
        <label>
          考生与批次
          <select
            value={i}
            onChange={(e) => {
              const j = Number(e.target.value);
              set(j);
              input(prefs[j].choices.join(","));
            }}
          >
            {prefs.map((pref, j) => (
              <option key={j} value={j}>
                {pref.student} · 第 {pref.batch} 批 · {pref.choices.join(" → ")}
              </option>
            ))}
          </select>
        </label>
        <label>
          新志愿（高中编号，逗号分隔）
          <input
            required
            value={value}
            onChange={(e) => input(e.target.value)}
          />
        </label>
        <button className="primary">调整志愿并重跑</button>
        <small>
          可选学校　{schools.map((s) => s.id + " " + s.name).join("　")}
        </small>
      </form>
      {i === cases[1] &&
        p.choices.join() === "B,A" &&
        r.results.find((s) => s.id === "S03")?.admission?.plan === "A3" && (
          <p className="note">
            S02 与 S03 同在第二梯度。S03 以 690
            分第一志愿拿到晴川唯一统招名额，718 分的 S02
            第一志愿星澜已满，轮到第二志愿时晴川也已满。
          </p>
        )}
      <div className="pair">
        {[r, changed === i ? after : undefined].map((run, j) => {
          const s = run?.results.find((s) => s.id === student);
          return (
            <section key={j}>
              <h2>
                {j ? "调整后" : "调整前"} {run && "#" + run.id}
              </h2>
              {run && s ? (
                <>
                  <p>
                    {student} · {s.score} 分 · 第 {p.batch} 批　
                    {run.data.preferences[i].choices.join(" → ")}
                  </p>
                  <h3>
                    {s.destination}{" "}
                    {s.admission && "· 第 " + s.admission.batch + " 批"}
                  </h3>
                  {run.logs
                    .filter((l) => l.student === student)
                    .map((l) => (
                      <p key={l.sequence}>
                        第 {l.batch} 批 · 志愿 {l.choice} · {l.school}　
                        <strong>{l.reason}</strong>　余额 {l.before ?? "无"} →{" "}
                        {l.after ?? "无"}
                      </p>
                    ))}
                </>
              ) : (
                <p>提交新志愿后在此查看完整运行结果。</p>
              )}
            </section>
          );
        })}
      </div>
      <h2>原运行 · 同批竞争顺序</h2>
      <Logs
        r={{
          ...r,
          logs: r.logs.filter(
            (l) => l.batch === p.batch && p.choices.includes(l.school),
          ),
        }}
      />
    </>
  );
}
