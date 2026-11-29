import { sampleCreativeProfile } from "../../shared/sample/profile.js";
const profile = sampleCreativeProfile("fixture-meta", "fixture-ad-0");
profile.fixture = false;
profile.entity = { ...profile.entity, kind: "ad" };
process.stdout.write(
  JSON.stringify({
    id: "fixture-profile",
    profile,
    status: "complete",
    gates: [],
    corrected: [],
  }),
);
