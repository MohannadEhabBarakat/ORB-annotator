"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { apiFetch } from "@/store/api";
import { Button } from "@/components/ui/button";
import type { SurveySubmissionData } from "./surveyFormWidget";

const SurveyFormWidget = dynamic(
    () => import("./surveyFormWidget"),
    { ssr: false, loading: () => <div className="text-sm text-center p-2 text-muted-foreground">Loading Survey...</div> }
);
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronUp, Upload, CircleQuestionMark } from "lucide-react";
import CollapsibleFileTree from "./files";
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import AddCase from "./addCase";
import { useSelector, useDispatch } from 'react-redux'
import type { RootState } from '@/store/store'
import { DatasetsLoader } from "./datasetsLoader";
import CollapsibleFilesLabelsTree from "./filesLabels";

import { LabelStatusToggle } from "./labelStatusToggle";
import { setStopRecording, setTriggerSave, setCaseStatus } from "@/store/features/annotator/annotator";

type WorkStatus = "not_started" | "in_progress" | "done";

const DRAFT_STORAGE_PREFIX = "orb_survey_draft:";
const inMemorySurveyDrafts = new Map<string, SurveySubmissionData>();

function getSurveyDraft(key: string | null): SurveySubmissionData | null {
    if (!key) return null;
    const cached = inMemorySurveyDrafts.get(key);
    if (cached) return cached;
    if (typeof window !== "undefined") {
        try {
            const raw = localStorage.getItem(DRAFT_STORAGE_PREFIX + key);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === "object" && parsed.data && typeof parsed.data === "object") {
                    const draft: SurveySubmissionData = { data: parsed.data };
                    inMemorySurveyDrafts.set(key, draft);
                    return draft;
                }
            }
        } catch {
            // Ignore storage/parse errors
        }
    }
    return null;
}

function setSurveyDraft(key: string | null, data: Record<string, any>) {
    if (!key) return;
    const draft: SurveySubmissionData = { data };
    inMemorySurveyDrafts.set(key, draft);
    if (typeof window !== "undefined") {
        try {
            localStorage.setItem(DRAFT_STORAGE_PREFIX + key, JSON.stringify(draft));
        } catch {
            // Ignore QuotaExceededError (e.g. when localStorage is full from cached masks)
        }
    }
}

function clearSurveyDraft(key: string | null) {
    if (!key) return;
    inMemorySurveyDrafts.delete(key);
    if (typeof window !== "undefined") {
        try {
            localStorage.removeItem(DRAFT_STORAGE_PREFIX + key);
        } catch {
            // Ignore storage errors
        }
    }
}

export default function ActiveLabelSurvey() {
    const [isOpen, setIsOpen] = useState(false);
    const [surveySchema, setSurveySchema] = useState<any>(null);
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [savedSubmission, setSavedSubmission] = useState<SurveySubmissionData | null>(null);
    const [isSurveyLoading, setIsSurveyLoading] = useState(false);
    const [labelStatus, setLabelStatus] = useState<WorkStatus>("not_started");
    const [isStatusLoading, setIsStatusLoading] = useState(false);
    const [showConfirmDone, setShowConfirmDone] = useState(false);
    const [showSurveyError, setShowSurveyError] = useState(false);


    const dispatch = useDispatch();
    const activeLabel = useSelector((state: RootState) => state.annotator.activeLabel);
    const selectedDataset = useSelector((state: RootState) => state.datasets.selectedDataset);
    const token = useSelector((state: RootState) => state.datasets.token);
    const workItem = useSelector((state: RootState) => state.datasets.workItem);
    const activeVolume = useSelector((state: RootState) => state.annotator.activeVolume);
    const lastSaved = useSelector((state: RootState) => state.annotator.lastSaved);

    const isByCase = workItem?.worklist_mode === "by_case";
    const caseName = workItem?.case_name || workItem?.case?.name || "";
    const isCaseReady = !isByCase || Boolean(workItem?.annotation_is_ready);

    const activeLabelPath =
        activeLabel && activeLabel.includes("label?label_path=")
            ? activeLabel.split("label?label_path=")[1] || ""
            : "";

    // Stable key for the active survey target:
    // - by_case mode: keyed on dataset/token/case (does NOT change when switching labels)
    // - by_label mode: keyed on dataset/label_path
    const surveyKey = isByCase
        ? selectedDataset && token && caseName && isCaseReady
            ? `by_case:${selectedDataset}:${token}:${caseName}`
            : null
        : selectedDataset && activeLabelPath
            ? `by_label:${selectedDataset}:${activeLabelPath}`
            : null;

    const surveyKeyRef = useRef<string | null>(surveyKey);
    useEffect(() => {
        surveyKeyRef.current = surveyKey;
    }, [surveyKey]);

    useEffect(() => {
        const CDN_SHEETS: { id: string; href: string }[] = [
            {
                id: "formio-bootstrap-isolated",
                href: "/formio-isolated.css",
            },
            {
                id: "formio-fa",
                href: "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/4.7.0/css/font-awesome.min.css",
            },
            {
                id: "formio-css",
                href: "https://cdn.jsdelivr.net/npm/formiojs@4.21.7/dist/formio.full.min.css",
            },
        ];

        CDN_SHEETS.forEach(({ id, href }) => {
            if (!document.getElementById(id)) {
                const link = document.createElement("link");
                link.rel = "stylesheet";
                link.id = id;
                link.href = href;
                document.head.appendChild(link);
            }
        });

        return () => {
            CDN_SHEETS.forEach(({ id }) => {
                document.getElementById(id)?.remove();
            });
        };
    }, []);

    useEffect(() => {
        let mounted = true;
        if (selectedDataset) {
            apiFetch<any>('/datasets/' + selectedDataset + '/survey')
                .then(schema => {
                    if (mounted) {
                        setSurveySchema(schema);
                    }
                })
                .catch(err => {
                    console.error("Failed to load survey schema", err);
                });
        }
        return () => { mounted = false };
    }, [selectedDataset]);

    useEffect(() => {
        let mounted = true;

        if (!surveyKey) {
            setIsSubmitted(false);
            setSavedSubmission(null);
            setIsSurveyLoading(false);
            setLabelStatus("not_started");
            dispatch(setCaseStatus("not_started"));
            return () => { mounted = false };
        }

        const extractSavedSubmission = (response: any): SurveySubmissionData | null => {
            const rawData = response?.response?.data;
            if (rawData && typeof rawData === "object") {
                return { data: rawData };
            }
            return null;
        };

        setSavedSubmission(null);
        setIsSubmitted(false);
        setIsSurveyLoading(true);
        setIsStatusLoading(true);

        if (isByCase) {
            apiFetch<any>(
                `/datasets/${encodeURIComponent(selectedDataset)}/survey_responses?case_name=${encodeURIComponent(caseName)}&token=${encodeURIComponent(token)}`
            )
                .then(response => {
                    if (!mounted) return;
                    setSavedSubmission(extractSavedSubmission(response));
                    const hasDraft = Boolean(getSurveyDraft(surveyKey));
                    setIsSubmitted(Boolean(response) && !hasDraft);
                })
                .catch(err => {
                    console.error("Failed to check if case survey is submitted", err);
                })
                .finally(() => {
                    if (mounted) setIsSurveyLoading(false);
                });

            apiFetch<any>(
                `/annotators/case-status?token=${encodeURIComponent(token)}&dataset_name=${encodeURIComponent(selectedDataset)}&case_name=${encodeURIComponent(caseName)}`
            )
                .then(response => {
                    if (mounted && response?.status) {
                        setLabelStatus(response.status);
                        dispatch(setCaseStatus(response.status));
                    }
                })
                .catch(err => {
                    console.error("Failed to fetch case status", err);
                })
                .finally(() => {
                    if (mounted) setIsStatusLoading(false);
                });

            return () => { mounted = false };
        }

        // Per-label mode (by_label)
        const labelPrefix = `by_label:${selectedDataset}:`;
        const label_path = surveyKey.startsWith(labelPrefix)
            ? surveyKey.slice(labelPrefix.length)
            : "";

        if (!label_path) {
            setIsSurveyLoading(false);
            setIsStatusLoading(false);
            return () => { mounted = false };
        }

        // Check survey submission status
        apiFetch<any>(`/datasets/${encodeURIComponent(selectedDataset)}/survey_responses?label_path=${encodeURIComponent(label_path)}`)
            .then(response => {
                if (!mounted) return;
                setSavedSubmission(extractSavedSubmission(response));
                const hasDraft = Boolean(getSurveyDraft(surveyKey));
                setIsSubmitted(Boolean(response) && !hasDraft);
            })
            .catch(err => {
                console.error("Failed to check if survey is submitted", err);
            })
            .finally(() => {
                if (mounted) setIsSurveyLoading(false);
            });

        // Fetch label status
        apiFetch<any>(`/annotators/label-status?label_path=${encodeURIComponent(label_path)}`)
            .then(response => {
                if (mounted && response?.status) {
                    setLabelStatus(response.status);
                    dispatch(setCaseStatus(response.status));
                }
            })
            .catch(err => {
                console.error("Failed to fetch label status", err);
            })
            .finally(() => {
                if (mounted) setIsStatusLoading(false);
            });

        return () => { mounted = false };
    }, [surveyKey, selectedDataset, isByCase, token, caseName, isCaseReady, dispatch]);

    const handleDraftChange = useCallback((data: Record<string, any>) => {
        setSurveyDraft(surveyKeyRef.current, data);
    }, []);

    const hasSurvey = surveySchema && Object.keys(surveySchema).length > 0;

    const handleStatusChange = (newStatus: WorkStatus) => {
        setShowSurveyError(false);
        if (newStatus === "done") {
            if (hasSurvey && !isSubmitted) {
                setShowSurveyError(true);
                setTimeout(() => setShowSurveyError(false), 5000);
                return;
            }
            setShowConfirmDone(true);
            return;
        }
        updateLabelStatus(newStatus);
    };

    const updateLabelStatus = (newStatus: WorkStatus) => {
        if (isByCase) {
            if (!selectedDataset || !token || !caseName || !isCaseReady) return;

            if (newStatus === "done") {
                dispatch(setStopRecording(true));
                dispatch(setTriggerSave(true));
            }

            setLabelStatus(newStatus);
            dispatch(setCaseStatus(newStatus));
            apiFetch(`/annotators/case-status`, {
                method: 'PATCH',
                body: JSON.stringify({
                    token,
                    case_name: caseName,
                    status: newStatus,
                    dataset_name: selectedDataset
                })
            })
                .catch(err => {
                    console.error("Failed to update case status", err);
                    alert("Failed to update status: " + err.message);
                });
            return;
        }

        if (!activeLabel || !activeLabel.includes("label?label_path=")) return;
        const label_path = activeLabel.split("label?label_path=")[1];
        if (!label_path || !selectedDataset) return;

        // Signal rrweb recorder to stop when marking as done
        if (newStatus === "done") {
            dispatch(setStopRecording(true));
            dispatch(setTriggerSave(true));
        }

        setLabelStatus(newStatus);
        dispatch(setCaseStatus(newStatus));
        apiFetch(`/annotators/label-status`, {
            method: 'PATCH',
            body: JSON.stringify({
                label_path,
                status: newStatus,
                dataset_name: selectedDataset
            })
        })
            .catch(err => {
                console.error("Failed to update label status", err);
                // Revert on error? Or just show alert
                alert("Failed to update status: " + err.message);
            });
    };

    const handleSubmit = (submission: any, formioInstance?: any) => {
        const submittedKey = surveyKey;

        if (isByCase) {
            if (!selectedDataset || !token || !caseName || !isCaseReady) {
                formioInstance?.emit('submitError', "Case is not ready or missing context");
                return;
            }

            const payload = {
                ...submission,
                metadata: {
                    ...(submission?.metadata || {}),
                    label_mapping: workItem?.label_mapping || [],
                },
            };

            apiFetch(
                `/datasets/${encodeURIComponent(selectedDataset)}/survey_responses?case_name=${encodeURIComponent(caseName)}&token=${encodeURIComponent(token)}`,
                {
                    method: 'POST',
                    body: JSON.stringify(payload)
                }
            )
                .then(() => {
                    formioInstance?.emit('submitDone');
                    clearSurveyDraft(submittedKey);
                    if (surveyKeyRef.current === submittedKey) {
                        if (submission?.data && typeof submission.data === "object") {
                            setSavedSubmission({ data: structuredClone(submission.data) });
                        }
                        setIsSubmitted(true);
                    }
                })
                .catch(err => {
                    console.error("Failed to save case survey response", err);
                    formioInstance?.emit('submitError', err.message);
                    alert("Failed to save survey response: " + err.message);
                });
            return;
        }

        console.log("Survey submitted for active label:", activeLabel, submission);
        if (!selectedDataset || !activeLabel || !activeLabel.includes("label?label_path=")) {
            formioInstance?.emit('submitError', "No active label or dataset");
            return;
        }

        const label_path = activeLabel.split("label?label_path=")[1];
        if (!label_path) return;

        apiFetch(`/datasets/${encodeURIComponent(selectedDataset)}/survey_responses?label_path=${encodeURIComponent(label_path)}`, {
            method: 'POST',
            body: JSON.stringify(submission)
        })
            .then(() => {
                // alert("Survey response saved successfully!");
                formioInstance?.emit('submitDone');
                clearSurveyDraft(submittedKey);
                if (surveyKeyRef.current === submittedKey) {
                    if (submission?.data && typeof submission.data === "object") {
                        setSavedSubmission({ data: structuredClone(submission.data) });
                    }
                    setIsSubmitted(true);
                }
                // setTimeout(() => setIsOpen(false), 1000);
            })
            .catch(err => {
                console.error("Failed to save survey response", err);
                formioInstance?.emit('submitError', err.message);
                alert("Failed to save survey response: " + err.message);
            });
    };

    const canInteract = isByCase
        ? Boolean(selectedDataset && token && caseName && isCaseReady)
        : Boolean(activeLabel && activeVolume);

    return (
        <Collapsible
            open={isOpen}
            onOpenChange={setIsOpen}
            className="flex w-full flex-col gap-2 px-4 max-h-[90%]"
        >
            <div className="w-full flex justify-between items-center">
                <div
                    className="flex items-center justify-start gap-4 px-4 cursor-pointer"
                    onClick={() => setIsOpen(!isOpen)}
                >
                    <CollapsibleTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8">
                            <ChevronUp
                                className={` transition-all  ease-in duration-200 ${isOpen ? "rotate-180" : "rotate-90"}`}
                            />
                            <span className="sr-only">Toggle details</span>
                        </Button>
                    </CollapsibleTrigger>
                    <h4 className="text-sm font-semibold">Status/feedback</h4>

                    <Tooltip>
                        <TooltipTrigger asChild>
                            <CircleQuestionMark
                                size={12}
                                className=" text-muted-foreground"
                            />
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>Submit a review for active annotation</p>
                        </TooltipContent>
                    </Tooltip>
                </div>

            </div>

            <CollapsibleContent className="flex  flex-col gap-2 max-h-full p-2">
                {isByCase && !isCaseReady ? (
                    <div className="text-sm text-center p-2 text-muted-foreground">
                        Case blocked until all assigned labels are ready.
                    </div>
                ) : (
                    <>
                        {canInteract && (
                            <div className="flex flex-col">
                                <LabelStatusToggle
                                    label={isByCase ? "Case Status" : "Label Status"}
                                    status={labelStatus}
                                    onChange={handleStatusChange}
                                    isLoading={isStatusLoading || labelStatus === "done"}
                                />
                                {showSurveyError && (
                                    <p className="text-xs text-red-500 font-medium animate-in fade-in slide-in-from-top-1 duration-300 mt-1">
                                        Please submit the survey before marking as Done.
                                    </p>
                                )}
                                {labelStatus === "done" && lastSaved && (
                                    <span className="text-xs text-muted-foreground animate-in fade-in slide-in-from-left-1 duration-300 mt-1">
                                        Last saved: {lastSaved}
                                    </span>
                                )}
                            </div>
                        )}
                        {canInteract && surveySchema && Object.keys(surveySchema).length > 0 ? (
                            <div style={{ backgroundColor: "white", padding: "10px", borderRadius: "8px" }} className="formio-isolated">
                                {isSurveyLoading ? (
                                    <div className="text-sm text-center p-4 text-muted-foreground">
                                        Loading Survey...
                                    </div>
                                ) : isSubmitted ? (
                                    <div className="flex flex-col items-center gap-4 py-8">
                                        <div className="text-green-600 font-semibold flex items-center gap-2">
                                            <span className="text-2xl">✓</span> Survey Submitted
                                        </div>
                                        <Button variant="outline" size="sm" onClick={() => setIsSubmitted(false)}>
                                            Edit Submission
                                        </Button>
                                    </div>
                                ) : (
                                    <SurveyFormWidget
                                        key={surveyKey || "no-survey"}
                                        surveySchema={surveySchema}
                                        initialSubmission={getSurveyDraft(surveyKey) ?? savedSubmission ?? undefined}
                                        onDraftChange={handleDraftChange}
                                        handleSubmit={handleSubmit}
                                    />
                                )}
                            </div>
                        ) : (
                            canInteract ? <div className="text-sm text-center p-2 text-muted-foreground">No survey available for this dataset.</div> : <div className="text-sm text-center p-2 text-muted-foreground">Select a case & label to view survey.</div>
                        )}
                    </>
                )}
            </CollapsibleContent>

            <Dialog open={showConfirmDone} onOpenChange={setShowConfirmDone}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Confirm Completion</DialogTitle>
                        <DialogDescription className="text-base text-foreground pt-4">
                            Are you sure you want to mark it as done? Once you do this you can't undo it
                        </DialogDescription>
                    </DialogHeader>
                    <div className="flex justify-center gap-4 mt-6">
                        <Button
                            variant="outline"
                            className="border-red-500 text-red-500 hover:bg-red-50 hover:text-red-600 bg-transparent px-8"
                            onClick={() => {
                                updateLabelStatus("done");
                                setShowConfirmDone(false);
                            }}
                        >
                            confirm
                        </Button>
                        <Button
                            className="bg-green-600 hover:bg-green-700 text-white px-8"
                            onClick={() => {
                                updateLabelStatus("in_progress");
                                setShowConfirmDone(false);
                            }}
                        >
                            in progress
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </Collapsible>

    );
}
