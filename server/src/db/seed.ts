import demo from "../../../data/demo-seed.json";
import { parse, split, type Data } from "../../../shared/model";
export const small = parse(demo);
/** 用固定线性同余序列生成千人样例，同分由考号顺序打破。 */
export function large(): Data {
  let seed = 20261212;
  /** 返回小于 max 的非负整数。 */
  function draw(max: number) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * max);
  }
  const middles = Array.from({ length: 10 }, (_, i) => ({
    id: "M" + i,
    name: "青云初中" + (i + 1) + "校",
  }));
  const d: Data = {
    rules: { ...small.rules },
    middles,
    schools: [],
    plans: [],
    qualifications: [],
    preferences: [],
    students: [],
  };
  const total = 100;
  const { first, second, third } = split(total, true);
  for (let i = 0; i < 8; i++) {
    const school = "H" + i;
    const track = i < 4 ? 3 : 4;
    d.schools.push({
      id: school,
      name: "海棠高中" + (i + 1) + "校",
      track,
      total,
      second: track === 3 ? second : 0,
    });
    if (track === 4)
      d.plans.push({ id: school + "T", school, batch: 4, quota: total });
    else {
      d.plans.push(
        { id: school + "Z", school, batch: 1, quota: first, line: 710 },
        { id: school + "T", school, batch: 3, quota: third },
      );
      for (const m of middles)
        d.plans.push({
          id: school + m.id,
          school,
          batch: 2,
          middle: m.id,
          quota: second / middles.length,
          line: 640,
        });
    }
  }
  const ties = new Map<number, number>();
  for (let i = 1; i <= 1000; i++) {
    const student = "K" + i;
    const score = 570 + draw(211);
    const tie = (ties.get(score) ?? 0) + 1;
    ties.set(score, tie);
    d.students.push({
      id: student,
      name: "模拟生" + i,
      score,
      tie,
      middle: "M" + draw(10),
    });
    for (const batch of [1, 2, 3, 4]) {
      if (batch === 1 && draw(4)) continue;
      const pool = d.schools
        .filter((s) => s.track === (batch === 4 ? 4 : 3))
        .map((s) => s.id);
      const choices = Array.from(
        { length: batch === 1 ? 1 : 3 },
        () => pool.splice(draw(pool.length), 1)[0],
      );
      d.preferences.push({ student, batch, choices });
      if (batch === 1)
        d.qualifications.push({
          id: "Q" + i,
          school: choices[0],
          student,
          rank: i,
          qualified: true,
        });
    }
  }
  return d;
}
