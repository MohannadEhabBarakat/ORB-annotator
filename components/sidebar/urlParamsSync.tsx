"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { apiFetch } from "@/store/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  fetchWorkItem,
  fetchWorklistSize,
  selectDataset,
  setToken,
} from "@/store/features/datasets/datasets";
import { setActive } from "@/store/features/sidebar/navSlice";
import { setActiveLabel, setActiveVolume } from "@/store/features/annotator/annotator";
import { clearLocalLabels } from "@/store/features/tools/labels";

interface WorklistIndexResponse {
  idx: number;
  page: number;
  worklist_size: number;
}

export default function UrlParamsSync() {
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();

  const selectedDataset = useAppSelector((state) => state.datasets.selectedDataset);
  const token = useAppSelector((state) => state.datasets.token);
  const workItem = useAppSelector((state) => state.datasets.workItem);
  const loadedDataset = useAppSelector((state) => state.datasets.loadedDataset);
  const loadedToken = useAppSelector((state) => state.datasets.loadedToken);

  const hasInitializedRef = useRef(false);
  const [isHydrating, setIsHydrating] = useState(true);

  // Direction 1: URL -> Redux (runs once on initial mount)
  useEffect(() => {
    if (hasInitializedRef.current) return;
    hasInitializedRef.current = true;

    const studyParam = (searchParams.get("study") || "").trim();
    const tokenParam = (searchParams.get("token") || "").trim();
    const caseParam = (searchParams.get("case") || "").trim();

    if (!studyParam && !tokenParam && !caseParam) {
      setIsHydrating(false);
      return;
    }

    dispatch(setActive("datasets"));
    if (studyParam) {
      dispatch(selectDataset(studyParam));
    }
    if (tokenParam) {
      dispatch(setToken(tokenParam));
    }

    if (!studyParam || !tokenParam) {
      setIsHydrating(false);
      return;
    }

    const hydrateWorklist = async () => {
      try {
        dispatch(setActiveLabel(""));
        dispatch(setActiveVolume(""));
        dispatch(clearLocalLabels());

        let targetPage = 1;
        let caseNotFound = false;

        if (caseParam) {
          try {
            const indexRes = await apiFetch<WorklistIndexResponse>(
              `/annotators/token/${encodeURIComponent(tokenParam)}/worklist-index?dataset_name=${encodeURIComponent(studyParam)}&case_name=${encodeURIComponent(caseParam)}`
            );
            if (typeof indexRes?.page === "number" && indexRes.page >= 1) {
              targetPage = indexRes.page;
            }
          } catch {
            caseNotFound = true;
          }
        }

        const size = await dispatch(
          fetchWorklistSize({
            token: tokenParam,
            selectedDataset: studyParam,
            initialPage: targetPage,
          })
        ).unwrap();

        if (size > 0) {
          if (caseNotFound) {
            toast.warning(`Case "${caseParam}" not found in worklist; showing first item.`);
          }
          const clampedPage = Math.min(Math.max(targetPage, 1), size);
          await dispatch(
            fetchWorkItem({
              token: tokenParam,
              dataset_name: studyParam,
              idx: clampedPage - 1,
            })
          ).unwrap();
        }
      } catch (err) {
        console.error("Failed to hydrate worklist from URL parameters:", err);
        toast.error("Failed to load annotator worklist for the provided study and token.");
      } finally {
        setIsHydrating(false);
      }
    };

    hydrateWorklist();
  }, [dispatch, searchParams]);

  // Direction 2: Redux -> URL (runs whenever form inputs or active case change)
  useEffect(() => {
    if (isHydrating || typeof window === "undefined") return;

    const params = new URLSearchParams(window.location.search);

    const trimmedStudy = selectedDataset.trim();
    if (trimmedStudy) {
      params.set("study", trimmedStudy);
    } else {
      params.delete("study");
    }

    const trimmedToken = token.trim();
    if (trimmedToken) {
      params.set("token", trimmedToken);
    } else {
      params.delete("token");
    }

    const matchesLoadedContext =
      Boolean(workItem) &&
      loadedDataset === selectedDataset &&
      loadedToken === token;

    const activeCaseName = matchesLoadedContext
      ? (workItem?.case_name || workItem?.case?.name || "").trim()
      : "";

    if (activeCaseName) {
      params.set("case", activeCaseName);
    } else {
      params.delete("case");
    }

    const nextSearch = params.toString();
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;

    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [isHydrating, selectedDataset, token, workItem, loadedDataset, loadedToken]);

  return null;
}
