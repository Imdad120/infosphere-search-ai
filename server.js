import express from "express";
import bodyParser from "express";
import mongoose from "mongoose";

import userRouter from "./Routes/user.js";
import contactRouter from "./Routes/contact.js";

const app = express();
app.use(bodyParser.json());

// User routes
app.use("/api/user", userRouter);

// Contact routes
app.use("/api/contact", contactRouter);

// Home route
app.get("/", (req, res) => {
  res.json({ ok: true });
});

const port = process.env.PORT ? Number(process.env.PORT) : 3000;

const MONGO_URL = process.env.MONGO_URL;

if (!MONGO_URL) {
  throw new Error("Missing MONGO_URL environment variable");
}

mongoose
  .connect(MONGO_URL)
  .then(() => {
    console.log("Connected to MongoDB");
    app.listen(port, () => console.log(`Server listening on port ${port}`));
  })
  .catch((err) => {
    console.error("MongoDB connection error:", err);
    process.exit(1);
  });

