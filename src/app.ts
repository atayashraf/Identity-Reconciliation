import express from "express";
import identifyRouter from "./routes/identify";

const app = express();

app.use(express.json());

// Health check
app.get("/", (_req, res) => {
  res.json({ status: "ok", message: "Identity Reconciliation Service" });
});

// Identity reconciliation endpoint
app.use("/identify", identifyRouter);

export default app;
