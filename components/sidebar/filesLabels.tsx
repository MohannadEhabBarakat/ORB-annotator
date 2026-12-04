import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronRightIcon, FolderIcon, DraftingCompass } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FileTreeItem } from "@/store/features/cases/cases";
import { useSelector, useDispatch } from 'react-redux'
import type { RootState } from '@/store/store'
import { setActiveLabel } from "@/store/features/annotator/annotator";
import { API_BASE_URL } from "@/store/api";
import { getNiivueMaskBlob } from "@/components/viewer/save";
import { addLocalLabel } from "@/store/features/tools/labels";

export default function CollapsibleFilesLabelsTree({ prefix, fileTree }: { prefix: string, fileTree: FileTreeItem[] }) {
  const BASE_URL = API_BASE_URL + "/annotations/{dataset_name}/label"
  const dataset_name = useSelector((state: RootState) => state.datasets.selectedDataset)
  const activeLabel = useSelector((state: RootState) => state.annotator.activeLabel)
  const nvRef = useSelector((state: RootState) => state.annotator.nvRef)

  const dispatch = useDispatch();

  const buildLabelUrl = (url: string) => {
    let full_url = BASE_URL.replace("{dataset_name}", dataset_name)
    full_url += "?label_path=" + url
    return full_url
  }

  const setSelectedLabel = async (url: string | undefined) => {
    if (!url) return;
    const full_url = buildLabelUrl(url);
    if (full_url === activeLabel) return;

    // Preserve any unsaved drawing on the currently active label before switching
    if (nvRef && activeLabel) {
      try {
        const blob = await getNiivueMaskBlob(nvRef as any, 'segmentation.nii.gz');
        const base64data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        localStorage.setItem(activeLabel, base64data);
        dispatch(addLocalLabel({ name: activeLabel, mask: base64data }));
      } catch (e) {
        console.error("No drawing layer found or failed to cache mask before switching label:", e);
      }
    }

    dispatch(setActiveLabel(full_url))
  }


  const renderLabels = (labels: FileTreeItem[] | undefined) => {
    if (!labels || labels.length === 0) return null;
    return (
      <div className="flex flex-col gap-0.5">
        {labels.map((label, idx) => {
          const fullUrl = label.url ? buildLabelUrl(label.url) : "";
          const isActive = Boolean(fullUrl && activeLabel === fullUrl);
          return (
            <Button
              key={label.url || `${prefix}_${idx}_${label.name}`}
              variant={isActive ? "secondary" : "link"}
              size="xs"
              className={`text-foreground grow justify-start gap-2 ${isActive ? "font-semibold" : ""}`}
              onDoubleClick={() => { setSelectedLabel(label.url) }}
            >
              <DraftingCompass />
              <span>{label.name}</span>
            </Button>
          );
        })}
      </div>
    );
  };
  const renderItem = (fileItem: FileTreeItem, idx: number) => {
    if (!fileItem) return null;
    const itemKey = fileItem.url || `${prefix}_${idx}_${fileItem.name}`;
    if ((fileItem.items && fileItem.items.length > 0) || (fileItem.labels && fileItem.labels.length > 0)) {
      return (
        <Collapsible key={itemKey}>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="group hover:bg-accent hover:text-accent-foreground w-full justify-start transition-none"
            >
              <ChevronRightIcon className="transition-transform group-data-[state=open]:rotate-90" />
              <FolderIcon />
              {fileItem.name}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="style-lyra:ml-4 mt-1 ml-5">
            {renderLabels(fileItem.labels)}
          </CollapsibleContent>
        </Collapsible>
      );
    }
    return (
      <div key={itemKey}>
        {renderLabels(fileItem.labels)}
      </div>
    );
  };

  return (
    <Card className=" w-full gap-2 max-h-full">
      <CardContent className="max-h-full">
        <ScrollArea className=" w-full h-full p-2">
          <div className="flex flex-col gap-1">
            {fileTree?.map((item, idx) => renderItem(item, idx))}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
