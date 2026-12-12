import { test, expect } from "vitest";
import seed from "../../data/demo-seed.json";
import { parse, issues } from "../../shared/model";
import {
  tier,
  simulate,
  statistics,
} from "../../server/src/domain/admission/engine";

const d = parse(seed);
test("边界与非整档", () => {
  expect([720, 719, 680, 679, 600, 599].map((n) => tier(n, d.rules))).toEqual([
    1,
    2,
    2,
    3,
    4,
    null,
  ]);
  expect(tier(601, { ...d.rules, L: 601 })).toBe(4);
});
test("逐轮人工名单、跨批退出、隔离、结转与守恒", () => {
  const r = simulate(d);
  expect(r.records.map((a) => a.student)).toEqual(
    "S04 S05 S06 S07 S08 S09 S10 S11 S03 S12 S01 S13 S14 S15".split(" "),
  );
  expect(r.carries.map((c) => [c.batch, c.target, c.amount])).toEqual([
    [1, "B3", 1],
    [2, "B3", 1],
  ]);
  expect(r.logs.find((l) => l.student === "S07" && l.batch === 2)?.reason).toBe(
    "计划已满",
  );
  expect(r.logs.find((l) => l.student === "S13" && l.batch === 2)?.reason).toBe(
    "无对应计划",
  );
  expect(r.logs.find((l) => l.student === "S08")?.reason).toBe("资格不符");
  expect(r.logs.find((l) => l.student === "S07")?.reason).toBe("未达控制线");
  expect(r.records.find((a) => a.student === "S01")?.school).toBe("C");
  expect(r.records.some((a) => a.student === "S02")).toBe(false);
  for (const p of statistics(r)) {
    expect(p.remaining).toBe(0);
    expect(p.quota + p.incoming - p.outgoing).toBe(p.count + p.remaining);
  }
  expect(simulate(d)).toEqual(r);
});
test("自招按排名，等线可进，前批排除", () => {
  const x = structuredClone(d);
  x.plans.find((p) => p.id === "B1")!.line = 740;
  x.qualifications[0].rank = 2;
  x.qualifications.push({
    id: "Q2",
    school: "B",
    student: "S08",
    rank: 1,
    qualified: true,
  });
  const r = simulate(x);
  expect(r.records[0].student).toBe("S08");
  expect(r.records.filter((a) => a.student === "S08")).toHaveLength(1);
  expect(r.carries).toHaveLength(1);
});
test("同档志愿优先，前置晴川后逆转", () => {
  const x = structuredClone(d);
  x.preferences
    .find((p) => p.student === "S02" && p.batch === 3)!
    .choices.reverse();
  expect(
    simulate(x).records.find((a) => a.school === "A" && a.batch === 3)?.student,
  ).toBe("S02");
});
test("高梯度二志愿先于低梯度一志愿，末位分可高于最低分", () => {
  const x = structuredClone(d);
  x.preferences = ["S10", "S09", "S03"].map((student, i) => ({
    student,
    batch: 4,
    choices: i === 1 ? ["D", "C"] : ["C"],
  }));
  x.plans.find((p) => p.id === "D4")!.quota = 0;
  x.schools[3].total = 0;
  const p = statistics(simulate(x)).find((p) => p.id === "C4")!;
  expect(p.minimum).toBe(720);
  expect(p.last).toMatchObject({ score: 730, choice: 2 });
  const empty = statistics(simulate({ ...x, preferences: [] }));
  expect(empty.find((p) => p.id === "C4")).toMatchObject({
    minimum: null,
    last: null,
    remaining: 2,
  });
  expect(empty.find((p) => p.id === "B3")?.remaining).toBe(7);
});
test("非法数据逐项拒绝", () => {
  const x = structuredClone(d);
  x.students.push(x.students[0]);
  x.preferences[0].choices = ["B", "B"];
  x.plans[0].quota = -1;
  x.rules.delta = 0;
  expect(issues(x).join()).toMatch(/同分序号/);
  expect(issues(x).join()).toMatch(/重复志愿/);
  expect(issues(x).join()).toMatch(/编号重复/);
  expect(issues(x).length).toBeGreaterThanOrEqual(5);
  expect(() => parse(x)).toThrow();
});
