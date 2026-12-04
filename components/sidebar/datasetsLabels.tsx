"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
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

export default function DatasetsLabels() {
    const [isOpen, setIsOpen] = useState(false);
    const [uploadOpen, setUploadOpen] = useState(false);
    const [fileTree, setFileTree] = useState<any[]>([]);
    const workItem = useSelector((state: RootState) => state.datasets.workItem);
    const annotation = useSelector((state: RootState) => state.datasets.workItem?.annotation);
    const annotations = useSelector((state: RootState) => state.datasets.workItem?.annotations);
    const annotation_is_ready = useSelector((state: RootState) => state.datasets.workItem?.annotation_is_ready);
    const worklist_mode = useSelector((state: RootState) => state.datasets.workItem?.worklist_mode);
    const ready_labels = useSelector((state: RootState) => state.datasets.workItem?.ready_labels);
    const total_labels = useSelector((state: RootState) => state.datasets.workItem?.total_labels);
    const type_ = useSelector((state: RootState) => state.datasets.workItem?.type_);

    const dispatch = useDispatch();

    useEffect(() => {
        if (workItem?.worklist_mode === "by_case") {
            console.log("File tree updated (by_case):", workItem.annotations);
            setFileTree(workItem.annotations || []);
        } else {
            console.log("File tree updated:", workItem?.annotation);
            setFileTree(workItem?.annotation ? [workItem.annotation] : []);
        }
    }, [workItem]);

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
                    <h4 className="text-sm font-semibold">Labels</h4>

                    <Tooltip>
                        <TooltipTrigger asChild>
                            <CircleQuestionMark
                                size={12}
                                className=" text-muted-foreground"
                            />
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>Double click on any file to show, right click to edit</p>
                        </TooltipContent>
                    </Tooltip>
                </div>

            </div>

            <CollapsibleContent className="flex  flex-col gap-2 max-h-full">
                {worklist_mode === "by_case" ? (
                    !annotation_is_ready ? (
                        <p className="text-xs text-muted-foreground px-2 py-1">
                            Waiting for all assigned labels to be ready ({ready_labels ?? 0} / {total_labels ?? 0} ready). Please come back later.
                        </p>
                    ) : annotations && annotations.length > 0 ? (
                        <CollapsibleFilesLabelsTree prefix="base_labels" fileTree={fileTree} />
                    ) : (
                        <p className="text-xs">No labels assigned for this case.</p>
                    )
                ) : annotation ? (
                    <CollapsibleFilesLabelsTree prefix="base_labels" fileTree={fileTree} />
                ) : type_ == "review" ? (
                    <p className="text-xs">No base annotation available. please come back later</p>
                ) : (
                    <p className="text-xs">No annotation. Create one to start</p>
                )}
            </CollapsibleContent>
        </Collapsible>

    );
}
