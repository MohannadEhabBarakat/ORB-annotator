"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronUp, Upload, CircleQuestionMark } from "lucide-react";
import CollapsibleFilesLabelsTree from "./filesCasesDatasets";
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
import CollapsibleFilesCasesTree from "./filesCasesDatasets";

export default function DatasetsCases() {
    const [isOpen, setIsOpen] = useState(false);
    const [uploadOpen, setUploadOpen] = useState(false);
    const [fileTree, setFileTree] = useState<any[]>([]);
    const workItem = useSelector((state: RootState) => state.datasets.workItem);
    const dispatch = useDispatch();

    useEffect(() => {
        console.log("File tree updated:", workItem?.case);
        setFileTree(workItem?.case ? [workItem.case] : []);
    }, [workItem]);

    const isBlockedByCase = workItem?.worklist_mode === "by_case" && !workItem.annotation_is_ready;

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
                    <h4 className="text-sm font-semibold">Case</h4>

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
                {isBlockedByCase ? (
                    <p className="text-xs text-muted-foreground px-2 py-1">
                        Case blocked until all assigned labels are ready ({workItem?.ready_labels ?? 0} / {workItem?.total_labels ?? 0} ready).
                    </p>
                ) : (
                    <CollapsibleFilesCasesTree prefix="case" fileTree={fileTree} />
                )}
            </CollapsibleContent>
        </Collapsible>



    );
}
