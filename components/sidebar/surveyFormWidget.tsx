"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Form } from "@formio/react";
import { Formio } from "formiojs";

export interface SurveySubmissionData {
    data: Record<string, any>;
    [key: string]: any;
}

interface SurveyFormWidgetProps {
    surveySchema: any;
    initialSubmission?: SurveySubmissionData;
    onDraftChange?: (data: Record<string, any>) => void;
    handleSubmit: (submission: any, formioInstance?: any) => void;
}

const FORM_OPTIONS = {
    iconset: "fontawesome",
};

function SurveyFormWidget({
    surveySchema,
    initialSubmission,
    onDraftChange,
    handleSubmit,
}: SurveyFormWidgetProps) {
    const formioInstanceRef = useRef<any>(null);
    const handleSubmitRef = useRef(handleSubmit);
    const onDraftChangeRef = useRef(onDraftChange);

    useEffect(() => {
        handleSubmitRef.current = handleSubmit;
    }, [handleSubmit]);

    useEffect(() => {
        onDraftChangeRef.current = onDraftChange;
    }, [onDraftChange]);

    // Snapshot initialSubmission once per mount (parent remounts via `key={surveyKey}`)
    // so Form.io hydrates without controlled-prop reset loops while the user types.
    const [mountSubmission] = useState<SurveySubmissionData | undefined>(() =>
        initialSubmission?.data
            ? { data: structuredClone(initialSubmission.data) }
            : undefined
    );

    useEffect(() => {
        // @ts-expect-error — Formio types are incomplete
        Formio.icons = "fontawesome";
    }, []);

    const handleFormReady = useCallback((formio: any) => {
        formioInstanceRef.current = formio;
    }, []);

    const handleFormChange = useCallback(
        (submission: any, flags?: any, modified?: boolean) => {
            if (!submission?.data) return;
            // Skip Form.io's initial render and programmatic submission hydration events
            if (flags?.fromSubmission || (!modified && !submission?.changed)) return;
            onDraftChangeRef.current?.(structuredClone(submission.data));
        },
        []
    );

    const handleFormSubmit = useCallback((sub: any) => {
        handleSubmitRef.current(sub, formioInstanceRef.current);
    }, []);

    return (
        // @ts-ignore - src is typed as required but we're passing the form schema directly
        <Form
            form={surveySchema}
            submission={mountSubmission}
            formReady={handleFormReady}
            onChange={handleFormChange}
            onSubmit={handleFormSubmit}
            options={FORM_OPTIONS}
        />
    );
}

export default memo(SurveyFormWidget);
