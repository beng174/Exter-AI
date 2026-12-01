import {recoverEmptyWorkspaces} from './onboarding/recovery.js';
import {recoverProfileSchemaRejections} from "./profiling/recovery.js";
import {enqueueAllCreativeIndexes} from "./infrastructure/creative-index-jobs.js";
import {canonicalWorkspaceBrands} from "./demo/reconcile.js";
import {workerDiagnostic} from "./infrastructure/worker-diagnostics.js";
import { basicAuth } from "./auth.js";
import { startDailyBackups } from "./infrastructure/backups.js";
import { infrastructureDatabase, initialiseInfrastructure, migrationDiagnostic } from "./infrastructure/database.js";
import { createServer } from "node:http";
import { resolve } from "node:path";
import express from "express";
import { createApp } from "./app.js";
import { openDatabase } from "./db.js";
import { startConnectionPolling } from "./connections.js";
import { recoverHostedValentteResearch } from "./demo/reconcile.js";
import {startHeapLogging} from "./infrastructure/process-memory.js";

basicAuth(); // Validate the production access gate before opening any databases.
for (const name of ["GEMINI_API_KEY","META_ACCESS_TOKEN","APIFY_TOKEN","YOUTUBE_API_KEY","DATABASE_URL"])
  console.log(`${name}: ${process.env[name] ? "configured" : "not configured"}`);
if (process.env.DATABASE_URL) {
  try {
    await initialiseInfrastructure(infrastructureDatabase(), {
      onProgress: phase => console.log(`Database initialisation: ${phase}.`),
      onRetry: error => console.warn(`${migrationDiagnostic(error)} Retrying within the startup deadline.`),
    });
    console.log("Database initialisation complete.");
  }
  catch (error) { console.error(migrationDiagnostic(error)); process.exit(1); }
}
console.log("Web initialisation: local_database.");
const db = openDatabase(undefined, false);
console.log("Web initialisation: routes.");
const app = createApp(db);
console.log("Web initialisation: recovery.");
app.locals.videoAnalysis.recoverInterruptedJobs();
recoverHostedValentteResearch(db);
// Keep boot limited to serving saved evidence. Browsers and model cold starts
// must be explicit operator actions, never competing with the web server for
// memory during deploy or restarting automatically after a process is killed.
// Queue only identities at deployment; projection is never part of startup.
if(process.env.DATABASE_URL)void enqueueAllCreativeIndexes(infrastructureDatabase(),canonicalWorkspaceBrands(db).filter(b=>b.mode!=="demo").map(b=>b.id)).catch(error=>console.error(JSON.stringify({event:"index_enqueue_failed",error:workerDiagnostic(error)})));
if(process.env.DATABASE_URL)void recoverProfileSchemaRejections(infrastructureDatabase(),db).then(count=>console.log(JSON.stringify({event:'profile_schema_recovery',count}))).catch(error=>console.error(JSON.stringify({event:'profile_schema_recovery_failed',error:workerDiagnostic(error)})));
const recoverSetup=async()=>{try{if(process.env.DATABASE_URL){const pool=infrastructureDatabase();await recoverEmptyWorkspaces(pool,db);await recoverProfileSchemaRejections(pool,db);}}catch(error){console.error(JSON.stringify({event:'setup_recovery_failed',error:workerDiagnostic(error)}));}};
void recoverSetup();let recovering=false;const setupRecovery=setInterval(()=>{if(!recovering){recovering=true;void recoverSetup().finally(()=>{recovering=false;});}},60000);setupRecovery.unref();
const stopPolling = startConnectionPolling(db);
const stopBackups = startDailyBackups(db);
const stopHeapLogging=startHeapLogging();
process.once("SIGTERM", () => {
  clearInterval(setupRecovery);
  stopPolling();
  stopBackups();
  stopHeapLogging();
  process.exit(0);
});
const server = createServer(app);
if (process.env.NODE_ENV === "production") {
  app.use(express.static(resolve("dist")));
  app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
} else {
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    server: { middlewareMode: true, hmr: { server } },
    appType: "spa",
  });
  app.use(vite.middlewares);
}
const port = Number(process.env.PORT || 3000);
console.log("Web initialisation: listening.");
server.listen(port, "0.0.0.0", () =>
  console.log(
    `Exter AI available on port ${port}. Sample/import workspaces available. Provider polling runs only after authorised account setup and a successful sync.`,
  ),
);
