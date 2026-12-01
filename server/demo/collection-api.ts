import type { Express, Response } from "express";
import type { DatabaseSync } from "node:sqlite";
import type { VideoAnalysisService } from "../video/service.js";
import { protectSettingsMutation } from "../request-guard.js";
import { DemoCollectionRequestError, DemoCollectionService, type DemoCollectionOptions } from "./collection.js";

export function attachDemoCollection(app: Express, db: DatabaseSync, video: VideoAnalysisService, options: DemoCollectionOptions = {}) {
  const service = new DemoCollectionService(db, video, options);
  app.locals.demoCollection = service;
  app.use("/api/demo-collection", protectSettingsMutation, (_req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    res.status(410).json({error:'This collection tool has been retired. Add competitors on Competitors or Data sources.'});
  });
  return service;
}
