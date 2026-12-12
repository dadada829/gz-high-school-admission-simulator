import express, { type ErrorRequestHandler } from "express";
import { resolve } from "node:path";
import { Problem } from "../../../shared/model";
import { small, large } from "../db/seed";
import { dataset, list, save, type DB } from "../repositories/store";
import { compare, csv, detail, execute, start } from "../services/run";
/** 构造单机 API。整包编辑保证计划和关联资料同时生效。 */
export function app(db: DB) {
  const server = express();
  server.use(express.json({ limit: "10mb" }));
  const api = express.Router();
  server.use("/api", api);
  api.get("/health", (_req, res) => res.json({ ok: true }));
  api.get("/dataset", (_req, res) => res.json(dataset(db)));
  api.get("/dataset/export", (_req, res) =>
    res.attachment("dataset.json").json(dataset(db)),
  );
  api.post("/dataset/import", (req, res) => res.json(save(db, req.body)));
  api.post("/demo/seed", (_req, res) => {
    if (dataset(db)) throw new Problem("已有基础资料，请使用重置或导入", 409);
    res.json(save(db, small));
  });
  api.post("/demo/reset", (req, res) => {
    if (req.body?.confirm !== true) throw new Problem("重置需要明确确认");
    res.json(save(db, small, true));
  });
  api.get("/demo/large", (_req, res) => res.json(large()));
  api.get("/simulations", (_req, res) => res.json(list(db)));
  api.post("/simulations", (req, res) => {
    const name = req.body?.name ?? "常规投档";
    if (typeof name !== "string" || !name.trim())
      throw new Problem("请填写运行名称");
    res.status(201).json({ id: start(db, name.trim()) });
  });
  const base = "/simulations/:id";
  api.param("id", (req, _res, next, value) => {
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))
      throw new Problem("运行编号不合法");
    next();
  });
  api.get(base, (req, res) => res.json(detail(db, +req.params.id)));
  for (const path of ["next-batch", "run-all"]) {
    api.post(base + "/" + path, (req, res) =>
      res.json({ id: execute(db, +req.params.id, path === "run-all") }),
    );
  }
  api.post(base + "/compare", (req, res) =>
    res.status(201).json({ id: compare(db, +req.params.id, req.body) }),
  );
  api.get(base + "/results", (req, res) => {
    const q = req.query;
    const r = detail(db, +req.params.id);
    res.json(
      r.results.filter(
        (s) =>
          (!q.student || s.id === q.student) &&
          (!q.middle || s.middle === q.middle) &&
          (!q.batch || String(s.admission?.batch) === q.batch) &&
          (!q.school || s.admission?.school === q.school) &&
          (!q.plan || s.admission?.plan === q.plan),
      ),
    );
  });
  api.get(base + "/statistics", (req, res) => {
    const { statistics, summaries, summary } = detail(db, +req.params.id);
    res.json({ statistics, summaries, summary });
  });
  api.get(base + "/logs", (req, res) => {
    const { logs, carries } = detail(db, +req.params.id);
    res.json({ logs, carries });
  });
  api.get(base + "/export.csv", (req, res) =>
    res
      .attachment("run-" + req.params.id + ".csv")
      .send(csv(detail(db, +req.params.id))),
  );
  api.use(() => {
    throw new Problem("接口不存在", 404);
  });
  server.use(express.static(resolve(process.env.DEMO_DIST || "dist")));
  /** 将请求错误转换为中文响应，未知异常保留服务端调用栈。 */
  const errors: ErrorRequestHandler = (err, _req, res, _next) => {
    const status =
      err instanceof Problem
        ? err.status
        : err.type === "entity.parse.failed" || err.type === "entity.too.large"
          ? 400
          : 500;
    if (status === 500) console.error(err);
    res
      .status(status)
      .json({
        error: {
          code: "HTTP_" + status,
          message:
            err instanceof Problem
              ? err.message
              : status === 400
                ? "JSON 格式错误或超过 10 MB"
                : "服务器错误，请查看终端",
        },
      });
  };
  server.use(errors);
  return server;
}
