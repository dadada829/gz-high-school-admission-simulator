import { open } from "./repositories/store";
import { app } from "./routes/app";
const port = Number(process.env.PORT || 3000);
app(open()).listen(port, "127.0.0.1", () =>
  console.log("本地投档服务 http://127.0.0.1:" + port),
);
