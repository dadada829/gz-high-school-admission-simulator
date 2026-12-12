import Database from "better-sqlite3";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { Problem, parse, type Data } from "../../../shared/model";
import { initial, type State } from "../domain/admission/engine";
export type DB = Database.Database;
export type Meta = {
  id: number;
  name: string;
  status: "ready" | "completed" | "in_progress";
  currentBatch: number;
  createdAt: string;
  completedAt: string | null;
  parent: number | null;
  label: string | null;
};
const columns =
  "id,name,status,current_batch currentBatch,created_at createdAt,completed_at completedAt,comparison_group_id parent,comparison_label label";
const tables = {
  plans: "run_plan_states",
  records: "admission_records",
  logs: "processing_logs",
  carries: "carryover_logs",
} as const;
/** 初始化文件或内存库，重复调用保留已有数据。 */
export function open(
  path = process.env.DB_PATH || "data/admission-demo.sqlite",
) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.exec(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
  return db;
}
/** 返回当前数据。空库以 null 表示。 */
export function dataset(db: DB): Data | null {
  const row = db.prepare("SELECT body FROM dataset").pluck().get() as
    string | undefined;
  return row ? JSON.parse(row) : null;
}
/** 在事务内整包校验并替换基础数据；重置时同时清除历史。 */
export function save(db: DB, value: unknown, reset = false) {
  return db.transaction(() => {
    const data = parse(value);
    if (reset) db.prepare("DELETE FROM simulation_runs").run();
    db.prepare(
      "INSERT INTO dataset VALUES(1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body",
    ).run(JSON.stringify(data));
    return data;
  })();
}
/** 读取按新到旧排列的运行摘要。 */
export function list(db: DB) {
  return db
    .prepare("SELECT " + columns + " FROM simulation_runs ORDER BY id DESC")
    .all() as Meta[];
}
/** 通过固定表名映射写入运行结果，流水只追加本批新增部分。 */
export function write(db: DB, id: number, state: State, previous?: State) {
  db.prepare("DELETE FROM run_plan_states WHERE run_id=?").run(id);
  for (const group of Object.keys(tables) as (keyof typeof tables)[]) {
    const stmt = db.prepare(
      "INSERT INTO " + tables[group] + "(run_id,body) VALUES(?,?)",
    );
    const offset = group === "plans" ? 0 : (previous?.[group].length ?? 0);
    for (const row of state[group].slice(offset))
      stmt.run(id, JSON.stringify(row));
  }
  const next = state.summaries.length + 1;
  const status =
    next === 5 ? "completed" : next === 1 ? "ready" : "in_progress";
  db.prepare(
    "UPDATE simulation_runs SET status=?,current_batch=?,summaries=?,completed_at=CASE WHEN ?=5 THEN CURRENT_TIMESTAMP END WHERE id=?",
  ).run(status, next, JSON.stringify(state.summaries), next, id);
}
/** 保存只读输入与初始余额，返回新的运行编号。 */
export function create(
  db: DB,
  d: Data,
  name: string,
  parent: number | null = null,
  label: string | null = null,
) {
  return db.transaction(() => {
    const id = Number(
      db
        .prepare(
          "INSERT INTO simulation_runs(name,status,current_batch,input_snapshot_json,comparison_group_id,comparison_label) VALUES(?,'ready',1,?,?,?)",
        )
        .run(name, JSON.stringify(d), parent, label).lastInsertRowid,
    );
    write(db, id, initial(d));
    return id;
  })();
}
/** 加载指定历史快照与有序明细，不读取当前基础资料。 */
export function read(db: DB, id: number) {
  const row = db
    .prepare(
      "SELECT " +
        columns +
        ",input_snapshot_json input,summaries FROM simulation_runs WHERE id=?",
    )
    .get(id) as Meta & { input: string; summaries: string };
  if (!row) throw new Problem("运行不存在", 404);
  const { input, summaries, ...meta } = row;
  const state: State = {
    plans: [],
    records: [],
    logs: [],
    carries: [],
    summaries: JSON.parse(summaries),
  };
  for (const group of Object.keys(tables) as (keyof typeof tables)[]) {
    state[group] = db
      .prepare(
        "SELECT body FROM " + tables[group] + " WHERE run_id=? ORDER BY rowid",
      )
      .pluck()
      .all(id)
      .map((body) => JSON.parse(body as string));
  }
  return { ...meta, data: JSON.parse(input) as Data, ...state };
}
