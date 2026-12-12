import { test, expect } from "vitest";
import { small } from "../../server/src/db/seed";
import { parse, split } from "../../shared/model";
import { simulate } from "../../server/src/domain/admission/engine";
import { open, save, read } from "../../server/src/repositories/store";
import { execute, start } from "../../server/src/services/run";

test("名额取整、无自招与统招余数", () => {
  expect(split(19, true)).toEqual({ first: 1, second: 9, third: 9 });
  expect(split(19, false)).toEqual({ first: 0, second: 9, third: 10 });
});
/** 去掉晴川二批额度，确保无人填报时也不会新增统招席位。 */
function singleSeat() {
  const d = structuredClone(small);
  d.plans.find((p) => p.id === "A2X")!.quota = 0;
  Object.assign(d.schools[0], { total: 1, second: 0 });
  return d;
}
test("梯度高者的二志愿抢到唯一名额，低梯度一志愿落选", () => {
  const d = singleSeat();
  d.preferences = [
    { student: "S03", batch: 3, choices: ["A"] },
    { student: "S10", batch: 3, choices: ["B", "A"] },
  ];
  d.plans
    .filter((p) => p.school === "B")
    .forEach((p) => {
      p.quota = 0;
    });
  Object.assign(d.schools[1], { total: 0, second: 0 });
  expect(simulate(parse(d)).records.map((a) => a.student)).toEqual(["S10"]);
});
test("同分仅余一席时按序号，逆序输入不改变结果", () => {
  const d = singleSeat();
  d.preferences = ["S11", "S10"].map((student) => ({
    student,
    batch: 3,
    choices: ["A"],
  }));
  expect(simulate(parse(d)).records.map((a) => a.student)).toEqual(["S10"]);
});
test("无志愿时按校合并二批余额，四批余额独立保留", () => {
  const r = simulate({ ...small, preferences: [] });
  expect(
    r.carries.find((c) => c.batch === 2 && c.school === "B"),
  ).toMatchObject({
    amount: 3,
    sources: [
      { id: "B2X", amount: 2 },
      { id: "B2Y", amount: 1 },
    ],
  });
  expect(r.plans.find((p) => p.id === "D4")?.remaining).toBe(3);
});
test("写入流水中断时回滚计划与进度，恢复后只结转一次", () => {
  const db = open(":memory:");
  save(db, small);
  const id = start(db, "回滚");
  db.exec(
    "CREATE TEMP TRIGGER abort_carry BEFORE INSERT ON carryover_logs BEGIN SELECT RAISE(ABORT,'模拟中断'); END",
  );
  expect(() => execute(db, id, false)).toThrow("模拟中断");
  expect(read(db, id)).toMatchObject({
    currentBatch: 1,
    logs: [],
    carries: [],
    summaries: [],
  });
  db.exec("DROP TRIGGER abort_carry");
  execute(db, id, true);
  expect(read(db, id).carries).toHaveLength(2);
  db.close();
});
test("批次限制、错误关联和输入边界", () => {
  for (const patch of [
    { batch: 4, school: "A" },
    { batch: 2, middle: "不存在" },
    { line: 599 },
    { quota: 1.5 },
  ]) {
    const d = structuredClone(small);
    Object.assign(d.plans[0], patch);
    expect(() => parse(d)).toThrow();
  }
  expect(() =>
    parse({
      ...small,
      qualifications: [
        ...small.qualifications,
        { ...small.qualifications[0], id: "Q2", student: "S08" },
      ],
    }),
  ).toThrow(/排名/);
  expect(() =>
    parse({
      ...small,
      preferences: [{ student: "S01", batch: 1, choices: ["A", "B"] }],
    }),
  ).toThrow(/超限/);
});
