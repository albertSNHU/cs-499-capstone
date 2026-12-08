"use client";

import { useEffect, useRef, useState } from "react";
import { loadGarden, saveGarden } from "@/graphql/gardens";
import {
  addPlant,
  configureGarden,
  draftsEqual,
  movePlacement,
  removePlacement,
  type EditResult,
  type GardenDraft,
  type PlantSummary,
} from "./garden";
import { notify, savedFeedback, savingFeedback } from "./gardenFeedback";

/** Distinguish a palette plant, an existing placement, and no current selection. */
type Selection = { plant: PlantSummary } | { placementId: string } | null;

/** Own the editable garden, saved baseline, selection, and save lifecycle while blocking edits during persistence. */
export function useGardenDraft() {
  const [draft, setDraft] = useState<GardenDraft | null>(null);
  const [saved, setSaved] = useState<GardenDraft | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [isSaving, setIsSaving] = useState(false);
  const saving = useRef(false);
  const mounted = useRef(false);
  const [selection, setSelection] = useState<Selection>(null);
  const dirty = !draftsEqual(draft, saved);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    mounted.current = true;
    let current = true;
    loadGarden()
      .then((garden) => {
        if (!current) return;
        setSaved(garden);
        setDraft(garden);
        setStatus("ready");
      })
      .catch(() => {
        if (current) setStatus("error");
      });
    return () => {
      mounted.current = false;
      current = false;
    };
  }, [loadAttempt]);

  /** Retry garden loading unless a save is in flight. */
  function load() {
    if (saving.current) return;
    setStatus("loading");
    setLoadAttempt((attempt) => attempt + 1);
  }

  /** Apply an accepted draft edit or display its validation error. */
  function change(result: EditResult) {
    if (!result.ok) {
      notify(result.message, "red");
      return false;
    }
    setDraft(result.draft);
    return true;
  }

  /** Apply validated name and dimensions to the local draft and report validation failures. */
  function configure(name: string, widthCells: number, heightCells: number) {
    if (saving.current) return false;
    if (!change(configureGarden(draft, name, widthCells, heightCells)))
      return false;
    notify(draft ? "Garden settings applied." : "Garden draft created.");
    return true;
  }

  /** Select a palette plant for placement unless a save is in flight. */
  function selectPlant(plant: PlantSummary) {
    if (!saving.current) setSelection({ plant });
  }

  /** Select an existing draft placement unless a save is in flight. */
  function selectPlacement(id: string) {
    if (saving.current) return;
    const placement = draft?.placements.find((p) => p.id === id);
    if (!placement) return;
    setSelection({ placementId: id });
  }

  /** Clear the selected plant or placement unless a save is in flight. */
  function clearSelection() {
    if (!saving.current) setSelection(null);
  }

  /** Add a locally identified plant placement through the draft validation rules. */
  function place(plant: PlantSummary, x: number, y: number) {
    if (!draft || saving.current) return;
    change(
      addPlant(draft, { id: crypto.randomUUID(), isNew: true, plant, x, y }),
    );
  }

  /** Move a placement within the local draft through the shared validation rules. */
  function move(id: string, x: number, y: number) {
    if (!draft || saving.current) return;
    change(movePlacement(draft, id, x, y));
  }

  /** Remove the selected placement from the draft and clear its selection. */
  function remove() {
    if (saving.current || !draft || !selection || !("placementId" in selection))
      return;
    if (!change(removePlacement(draft, selection.placementId))) return;
    setSelection(null);
    notify("Placement removed.");
  }

  /** Persist the complete draft and adopt canonical server IDs, preserving the draft after failure. */
  async function save() {
    if (!draft || saving.current) return;

    // Block another save or edit before the screen updates.
    saving.current = true;
    setIsSaving(true);
    savingFeedback();
    try {
      const canonical = await saveGarden(draft);

      // Session transitions unmount private pages. A late save must not publish
      // state or global notifications after that page has gone away.
      if (!mounted.current) return;

      // New placements receive server IDs. Match their response-only client IDs
      // so the selected plant stays selected after its first save.
      setSelection((selected) => {
        if (!selected || !("placementId" in selected)) return selected;
        const placement = canonical.placements.find(
          (p) =>
            p.clientId === selected.placementId ||
            p.id === selected.placementId,
        );
        return placement ? { placementId: placement.id } : null;
      });
      setSaved(canonical);
      setDraft(canonical);
      savedFeedback();
    } catch (cause) {
      if (!mounted.current) return;
      savedFeedback(
        cause instanceof Error
          ? cause.message
          : "Save failed. Your draft is preserved; try Save again.",
      );
    } finally {
      saving.current = false;
      if (mounted.current) setIsSaving(false);
    }
  }

  /** Restore the last saved garden and clear selection unless a save is in flight. */
  function discard() {
    if (saving.current) return;
    setDraft(saved);
    setSelection(null);
    notify("Changes discarded.");
  }

  return {
    draft,
    dirty,
    status,
    isSaving,
    selection,
    load,
    configure,
    selectPlant,
    selectPlacement,
    clearSelection,
    place,
    move,
    remove,
    save,
    discard,
  };
}
