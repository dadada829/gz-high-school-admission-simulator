import { Problem, parse, titles } from "../../../shared/model";
import { advance, statistics, tier } from "../domain/admission/engine";
import { create, dataset, read, write, type DB } from "../repositories/store";
import { z } from "zod";
import { small } from "../db/seed";
/** 新建运行前重新检查基础资料，空库不允许推进。 */
export function start(db: DB, name: string) {
  const d = dataset(db);
  if (!d || !d.students.length || !d.plans.length)
    throw new Problem("请先载入考生和计划");
  return create(db, parse(d), name);
}
/** 每批在独立事务内读取进度、投档及结转，完成后拒绝再次执行。 */
export function execute(db: DB, id: number, all: boolean) {
  let next: number;
  do {
    next = db.transaction(() => {
      const r = read(db, id);
      if (r.status === "completed") throw new Problem("该运行已完成", 409);
      const state = advance(
        r.data,
        {
          plans: r.plans,
          records: r.records,
          logs: r.logs,
          carries: r.carries,
          summaries: r.summaries,
        },
        r.currentBatch,
      );
      write(db, id, state, r);
      return r.currentBatch + 1;
    })();
  } while (all && next <= 4);
  return id;
}
const change = z.strictObject({
  student: z.string(),
  batch: z.number().int().min(1).max(4),
  choices: z.array(z.string()).min(1),
});
/** 从完成快照派生新运行，唯一可改字段为指定批次的志愿序列。 */
export function compare(db: DB, id: number, body: unknown) {
  return db.transaction(() => {
    const r = read(db, id);
    if (r.status !== "completed") throw new Problem("请先完成四批投档", 409);
    const result = change.safeParse(body);
    if (!result.success) throw new Problem("仅允许提交考生、批次和志愿列表");
    const { student, batch, choices } = result.data;
    const pref = r.data.preferences.find(
      (p) => p.student === student && p.batch === batch,
    );
    if (!pref) throw new Problem("原快照无该志愿");
    if (pref.choices.join("/") === choices.join("/"))
      throw new Problem("请先调整志愿");
    pref.choices = choices;
    const label = student + " · 第" + batch + "批";
    return execute(
      db,
      create(db, parse(r.data), "调整后 · " + label, id, label),
      true,
    );
  })();
}
/** 汇总所有考生去向及分数分布，未完成时标注待投档状态。 */
export function detail(db: DB, id: number) {
  const r = read(db, id);
  const records = new Map(r.records.map((a) => [a.student, a]));
  const names = new Map(r.data.schools.map((s) => [s.id, s.name]));
  const middles = new Map(r.data.middles.map((m) => [m.id, m.name]));
  const distribution = new Map<number, number>();
  const results = r.data.students.map((s) => {
    const a = records.get(s.id);
    const level = tier(s.score, r.data.rules);
    distribution.set(level ?? 0, (distribution.get(level ?? 0) ?? 0) + 1);
    return {
      ...s,
      level,
      admission: a,
      middleName: middles.get(s.middle)!,
      destination: a
        ? names.get(a.school)!
        : r.status === "completed"
          ? "未录取"
          : "待录取",
    };
  });
  const total = r.plans.reduce((n, p) => n + p.quota, 0);
  const count = r.records.length;
  const summary = {
    total,
    count,
    pending: results.length - count,
    rate: total ? count / total : null,
    distribution: [...distribution].sort(([a], [b]) => a - b),
  };
  // 只对完整教学样例展示预设结论，避免编号相同的自定义资料套用案例。
  const demo = JSON.stringify(r.data) === JSON.stringify(small);
  const batchStats = r.summaries.map((s) => {
    const plans = r.plans.filter((p) => p.batch === s.batch);
    const quota = plans.reduce((n, p) => n + p.quota + p.incoming, 0);
    return { ...s, quota, rate: quota ? s.count / quota : null };
  });
  return {
    ...r,
    demo,
    summary,
    batchStats,
    results,
    statistics: statistics(r),
  };
}
export type Run = ReturnType<typeof detail>;
/** 导出全体去向，转义引号并阻止表格软件将名称解析为公式。 */
export function csv(r: Run) {
  const rows = [
    [
      "考号",
      "姓名",
      "初中",
      "总分",
      "同分序号",
      "去向",
      "批次",
      "类别",
      "计划",
      "志愿序号",
      "说明",
    ],
    ...r.results.map((s) => {
      const a = s.admission;
      const reasons = r.logs
        .filter((l) => l.student === s.id)
        .map((l) => l.school + " " + l.reason)
        .join("；");
      return [
        s.id,
        s.name,
        s.middleName,
        s.score,
        s.tie,
        s.destination,
        a?.batch,
        a && titles[a.batch],
        a?.plan,
        a?.choice,
        reasons || "无已处理志愿",
      ];
    }),
  ];
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v ?? "")
                .replace(/^[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n")
  );
}
