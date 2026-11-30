import { initializeApp } from "firebase-admin/app";

initializeApp();

export { healthCheck } from "./ai/health.js";
export { chat, analyzeEvaluationPatterns } from "./ai/chat.js";
export { weeklyReview, generateWeeklyReviewNow } from "./ai/evaluate.js";
export { generateLearnerSynthesisNow } from "./ai/learnerSynthesis.js";
export {
  generateMonthlyReview,
  generateMonthlyReviewNow,
  publishMonthlyReview,
  unpublishMonthlyReview,
  auditMonthlyReviewSources,
} from "./ai/monthlyReview.js";
export { generateActivity } from "./ai/generate.js";
export { generateImage, generateAvatarPiece, generateStarterAvatar, transformAvatarPhoto, generateArmorPiece, generateBaseCharacter, generateArmorSheet, generateArmorReference, extractFeatures, generateMinecraftSkin, generateMinecraftFace, enhanceSketch } from "./ai/imageGen.js";
export { transcribeAudio } from "./ai/tasks/transcribeAudio.js";
export { fileFeatureRequests } from "./feedback/fileFeatureRequests.js";
export {
  generateCompliancePack,
  sweepCompliancePacks,
} from "./records/generateCompliancePack.js";
export { submitCatalogOrder } from "./business/submitCatalogOrder.js";
export { blockMuncherAsk } from "./blockMuncherAsk/callable.js";
