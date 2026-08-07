import { generateSummary } from "./openrouter";

generateSummary("Football")
  .then(console.log)
  .catch(console.error);