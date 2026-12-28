import type { EngineAnalysisSnapshot } from "@shared/types/analysis";
import type { EngineSearchClient, SearchExecutionParams } from "@main/engine/engineSearchClient";

type FakeSearchHandler = (params: SearchExecutionParams) => Promise<EngineAnalysisSnapshot> | EngineAnalysisSnapshot;

export class FakeEngineSearchClient implements EngineSearchClient {
  public readonly searchCalls: SearchExecutionParams[] = [];
  public resetNewGameCalls = 0;

  private readonly searchHandler: FakeSearchHandler;

  public constructor(searchHandler: FakeSearchHandler) {
    this.searchHandler = searchHandler;
  }

  public async executeSearch(params: SearchExecutionParams): Promise<EngineAnalysisSnapshot> {
    this.searchCalls.push(params);
    return await this.searchHandler(params);
  }

  public requestStopIfSearching(): void {}

  public async stopActiveSearch(): Promise<void> {}

  public async resetNewGame(): Promise<void> {
    this.resetNewGameCalls += 1;
  }

  public shutdownProcess(): void {}

  public dispose(_immediate: boolean): void {}
}

export function createSnapshot(params: {
  fen: string;
  bestMoveUci?: string | null;
  cp?: number;
  secondCp?: number;
  jobId?: number;
}): EngineAnalysisSnapshot {
  const bestMoveUci = params.bestMoveUci ?? "e2e4";
  const lines = [
    {
      multipv: 1,
      score: { type: "cp" as const, value: params.cp ?? 20 },
      pvUciMoves: bestMoveUci ? [bestMoveUci] : [],
    },
  ];

  if (params.secondCp !== undefined) {
    lines.push({
      multipv: 2,
      score: { type: "cp" as const, value: params.secondCp },
      pvUciMoves: ["d2d4"],
    });
  }

  const snapshot: EngineAnalysisSnapshot = {
    fen: params.fen,
    bestMoveUci,
    lines,
  };

  if (params.jobId !== undefined) {
    snapshot.jobId = params.jobId;
  }

  return snapshot;
}
