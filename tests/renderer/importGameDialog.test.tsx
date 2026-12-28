// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ImportGameDialog } from "@/features/import/components/ImportGameDialog";
import { I18nProvider } from "@/i18n";

describe("ImportGameDialog depth selector", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders Fast (12), Balanced (15), and Deep (18) options and submits the selected preset", async () => {
    const onImport = vi.fn(async () => {});

    render(
      <I18nProvider>
        <ImportGameDialog open isClosable={false} hideOverlay modal={false} onImport={onImport} />
      </I18nProvider>
    );

    expect(screen.getByText("Rápida")).toBeTruthy();
    expect(screen.getByText("(Prof. 12)")).toBeTruthy();
    expect(screen.getByText("Balanceada")).toBeTruthy();
    expect(screen.getByText("(Prof. 15)")).toBeTruthy();
    expect(screen.getByText("Profunda")).toBeTruthy();
    expect(screen.getByText("(Prof. 18)")).toBeTruthy();

    fireEvent.click(screen.getByText("Profunda"));
    fireEvent.change(screen.getByLabelText("Notação PGN ou posição FEN"), {
      target: { value: "1. e4 e5" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Carregar no Tabuleiro" }));

    await waitFor(() => {
      expect(onImport).toHaveBeenCalledWith("1. e4 e5", "deep");
    });
  });
});
