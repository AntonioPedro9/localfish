import type { UserFacingErrorTranslations } from "@shared/errors/errorCatalog";
import type { AnalysisDepthPreset } from "@shared/types/analysis";
import type { ChessPieceType, MoveClassification } from "@shared/types/chess";

interface MoveClassificationText {
  readonly label: string;
  readonly description: string;
}

export interface TranslationDictionary {
  readonly common: {
    readonly close: string;
    readonly languageSelectorLabel: string;
    readonly switchToPortuguese: string;
    readonly switchToEnglish: string;
  };
  readonly errorBoundary: {
    readonly title: string;
    readonly description: string;
    readonly reloadButton: string;
  };
  readonly players: {
    readonly white: string;
    readonly black: string;
    readonly playersHeader: string;
  };
  readonly pieces: Record<ChessPieceType, string>;
  readonly board: {
    readonly workspaceAriaLabel: string;
    readonly flipBoardTooltip: string;
    readonly flipBoardAriaLabel: string;
    readonly clockActiveTooltip: string;
    readonly clockWaitingTooltip: string;
    readonly evaluationTooltip: (label: string) => string;
    readonly checkmateLabel: string;
    readonly promotionDialogTitle: string;
    readonly promotionDialogDescription: string;
  };
  readonly importDialog: {
    readonly title: string;
    readonly description: string;
    readonly textareaAriaLabel: string;
    readonly placeholder: string;
    readonly depthSelectorAriaLabel: string;
    readonly depthAbbreviation: (depth: number) => string;
    readonly depthPresets: Record<AnalysisDepthPreset, string>;
    readonly loadingButton: string;
    readonly submitButton: string;
  };
  readonly review: {
    readonly panelAriaLabel: string;
    readonly evaluationChartAriaLabel: string;
    readonly startInteractiveButton: string;
    readonly newAnalysisButton: string;
    readonly newAnalysisTooltip: string;
    readonly summaryHeaderButton: string;
    readonly positionAnalysisHeader: string;
    readonly moveCounter: (currentPly: number, totalPlies: number) => string;
    readonly analyzingTitle: string;
    readonly analyzingProgress: (currentPly: number, totalPlies: number, moveSan: string, percentage: number) => string;
    readonly progressAriaLabel: string;
    readonly cancelReviewTooltip: string;
    readonly reviewFailedTitle: string;
    readonly accuracyLabel: string;
    readonly estimatedRatingLabel: string;
    readonly emptyMoveList: string;
  };
  readonly exploration: {
    readonly label: (stepsCount: number) => string;
    readonly undoTooltip: string;
    readonly undoAriaLabel: string;
    readonly redoTooltip: string;
    readonly redoAriaLabel: string;
    readonly resetTooltip: string;
    readonly resetButton: string;
  };
  readonly navigation: {
    readonly firstMoveTooltip: string;
    readonly firstMoveAriaLabel: string;
    readonly previousMoveTooltip: string;
    readonly previousMoveAriaLabel: string;
    readonly nextMoveTooltip: string;
    readonly nextMoveAriaLabel: string;
    readonly lastMoveTooltip: string;
    readonly lastMoveAriaLabel: string;
  };
  readonly classifications: Record<MoveClassification, MoveClassificationText>;
  readonly errors: UserFacingErrorTranslations;
}

export const ptBR: TranslationDictionary = {
  common: {
    close: "Fechar",
    languageSelectorLabel: "Selecionar idioma",
    switchToPortuguese: "Português (Brasil)",
    switchToEnglish: "English (US)",
  },
  errorBoundary: {
    title: "Algo deu errado na interface",
    description: "Ocorreu um erro inesperado ao renderizar a aplicação. Recarregue para continuar.",
    reloadButton: "Recarregar Aplicação",
  },
  players: {
    white: "Brancas",
    black: "Pretas",
    playersHeader: "Jogadores",
  },
  pieces: {
    p: "Peão",
    b: "Bispo",
    n: "Cavalo",
    r: "Torre",
    q: "Dama",
  },
  board: {
    workspaceAriaLabel: "Tabuleiro e informações da partida",
    flipBoardTooltip: "Inverter tabuleiro (Tecla F)",
    flipBoardAriaLabel: "Inverter tabuleiro",
    clockActiveTooltip: "Tempo restante (Vez do jogador)",
    clockWaitingTooltip: "Tempo restante (Aguardando lance)",
    evaluationTooltip: (label) => `Avaliação Stockfish: ${label}`,
    checkmateLabel: "Xeque-mate",
    promotionDialogTitle: "Promover Peão",
    promotionDialogDescription: "Escolha a peça para promover o peão.",
  },
  importDialog: {
    title: "Importar Partida",
    description: "Cole o texto de uma partida em formato PGN ou uma posição FEN.",
    textareaAriaLabel: "Notação PGN ou posição FEN",
    placeholder: `Exemplo PGN:
1. e4 e5 2. Nf3 Nc6 3. Bb5 a6

Exemplo FEN:
r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3`,
    depthSelectorAriaLabel: "Profundidade da análise",
    depthAbbreviation: (depth) => `Prof. ${depth}`,
    depthPresets: {
      fast: "Rápida",
      balanced: "Balanceada",
      deep: "Profunda",
    },
    loadingButton: "Carregando...",
    submitButton: "Carregar no Tabuleiro",
  },
  review: {
    panelAriaLabel: "Painel de revisão da partida",
    evaluationChartAriaLabel: "Gráfico de avaliação da partida",
    startInteractiveButton: "Iniciar Revisão",
    newAnalysisButton: "Nova Análise",
    newAnalysisTooltip: "Importar outra partida ou posição FEN",
    summaryHeaderButton: "Resumo da Revisão",
    positionAnalysisHeader: "Análise de Posição",
    moveCounter: (currentPly, totalPlies) => `Lance ${currentPly}/${totalPlies}`,
    analyzingTitle: "Analisando partida com Stockfish...",
    analyzingProgress: (currentPly, totalPlies, moveSan, percentage) =>
      `Lance ${currentPly} de ${totalPlies}${moveSan ? ` (${moveSan})` : ""} — ${percentage}%`,
    progressAriaLabel: "Progresso da revisão",
    cancelReviewTooltip: "Cancelar revisão",
    reviewFailedTitle: "Falha na revisão da partida",
    accuracyLabel: "Precisão",
    estimatedRatingLabel: "Rating estimado",
    emptyMoveList: "Nenhum lance registrado. Jogue lances no tabuleiro para analisar.",
  },
  exploration: {
    label: (stepsCount) => (stepsCount > 1 ? `Variante livre (${stepsCount} lances)` : "Variante livre"),
    undoTooltip: "Desfazer lance da variante (Ctrl+Z)",
    undoAriaLabel: "Desfazer lance da variante",
    redoTooltip: "Refazer lance da variante (Ctrl+Y)",
    redoAriaLabel: "Refazer lance da variante",
    resetTooltip: "Resetar variante (Esc)",
    resetButton: "Resetar",
  },
  navigation: {
    firstMoveTooltip: "Posição inicial (Home)",
    firstMoveAriaLabel: "Posição inicial",
    previousMoveTooltip: "Lance anterior (Seta Esquerda)",
    previousMoveAriaLabel: "Lance anterior",
    nextMoveTooltip: "Próximo lance (Seta Direita)",
    nextMoveAriaLabel: "Próximo lance",
    lastMoveTooltip: "Último lance (End)",
    lastMoveAriaLabel: "Último lance",
  },
  classifications: {
    brilliant: {
      label: "Brilhante",
      description: "Recurso tático ou sacrifício extraordinário.",
    },
    great: {
      label: "Excelente",
      description: "Lance crítico que encontra a única boa continuação.",
    },
    book: {
      label: "Livro",
      description: "Lance padrão de abertura da teoria de xadrez.",
    },
    best: {
      label: "Melhor",
      description: "O lance número 1 calculado pelo Stockfish.",
    },
    excellent: {
      label: "Ótimo",
      description: "Lance fortíssimo com perda mínima de avaliação.",
    },
    good: {
      label: "Bom",
      description: "Lance sólido que mantém o equilíbrio da posição.",
    },
    inaccuracy: {
      label: "Imprecisão",
      description: "Pequeno deslize que cede iniciativa ou vantagem leve.",
    },
    mistake: {
      label: "Erro",
      description: "Lance ruim que compromete significativamente a avaliação.",
    },
    miss: {
      label: "Chance Perdida",
      description: "Deixou passar uma chance clara de vitória ou tática decisiva.",
    },
    blunder: {
      label: "Capivarada",
      description: "Capivarada que entrega material decisivo ou a vitória.",
    },
  },
  errors: {
    IPC_COMMUNICATION_FAILED: "Ocorreu um erro inesperado na comunicação com o motor.",
    IPC_UCI_HISTORY_TOO_LONG: ({ maxMoves }) =>
      `O histórico excede o limite máximo de ${maxMoves} meios-lances suportados.`,
    IPC_REVIEW_TOO_MANY_MOVES: ({ maxMoves }) =>
      `A partida excede o limite máximo de ${maxMoves} meios-lances suportados para revisão.`,
    CHESS_EMPTY_INPUT: "Insira um código PGN ou uma posição FEN válida.",
    CHESS_INVALID_DATA: "Dados PGN ou FEN inválidos.",
    CHESS_FEN_VALIDATION_FAILED: ({ detail }) => `FEN inválido: ${detail ?? "formato incorreto"}`,
    CHESS_PGN_EMPTY: "Nenhum lance ou cabeçalho PGN válido foi encontrado no texto informado.",
    CHESS_PGN_PARSE_FAILED: "Não foi possível interpretar o PGN fornecido. Verifique a notação dos lances.",
    CHESS_PGN_TOO_MANY_MOVES: ({ maxMoves }) =>
      `A partida excede o limite máximo de ${maxMoves} meios-lances suportados.`,
    CHESS_PGN_INVALID_FEN_HEADER: ({ detail }) => `Cabeçalho FEN inválido no PGN: ${detail ?? "formato incorreto"}`,
    ENGINE_UNSUPPORTED_PLATFORM: ({ platformKey }) =>
      `Plataforma/arquitetura não suportada para o Stockfish local: ${platformKey}.`,
    ENGINE_BINARY_NOT_FOUND: ({ binaryPath }) =>
      `Binário do Stockfish não encontrado em: ${binaryPath}. ` +
      `Execute "npm run download:stockfish" em desenvolvimento ou reinstale o aplicativo.`,
    ENGINE_BINARY_NOT_A_FILE: ({ binaryPath }) =>
      `O caminho do Stockfish não aponta para um arquivo executável válido: ${binaryPath}.`,
    ENGINE_BINARY_CORRUPTED: ({ binaryPath }) =>
      `O binário do Stockfish está vazio ou corrompido: ${binaryPath}. ` +
      `Execute "npm run download:stockfish -- --force" ou reinstale o aplicativo.`,
    ENGINE_BINARY_UNREADABLE: ({ binaryPath }) =>
      `Não foi possível inspecionar o binário do Stockfish em: ${binaryPath}.`,
    ENGINE_BINARY_NOT_EXECUTABLE: ({ binaryPath }) =>
      `O binário do Stockfish não possui permissão de execução (+x): ${binaryPath}.`,
    ENGINE_PROCESS_ERROR: ({ detail }) => `Falha na execução do processo Stockfish: ${detail}`,
    ENGINE_PROCESS_EXITED: ({ code, signal, stderrLine }) => {
      const stderrSummary = stderrLine ? ` | stderr: ${stderrLine}` : "";
      return `Processo do Stockfish encerrado inesperadamente (código: ${code}, sinal: ${signal})${stderrSummary}.`;
    },
    ENGINE_UNAVAILABLE_MULTIPV: "Processo do Stockfish indisponível para configurar MultiPV.",
    ENGINE_NOT_READY_FOR_SEARCH: "Processo do Stockfish não está pronto para iniciar a busca.",
    ENGINE_UNAVAILABLE_HANDSHAKE: "Processo do Stockfish indisponível durante handshake UCI.",
    ENGINE_UNAVAILABLE_READY: "Processo do Stockfish indisponível para sincronização 'isready'.",
    ENGINE_TIMEOUT_UCIOK: "Timeout aguardando 'uciok' da engine UCI Stockfish.",
    ENGINE_TIMEOUT_READYOK: "Timeout aguardando 'readyok' da engine UCI Stockfish.",
    ENGINE_LIVE_ANALYSIS_FAILED: "Falha ao executar análise ao vivo no motor.",
    ENGINE_LIVE_ANALYSIS_START_FAILED: "Erro ao iniciar análise em tempo real.",
    ENGINE_REVIEW_FAILED: "Não foi possível concluir a revisão da partida.",
  },
};
