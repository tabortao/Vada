import { TopBar } from "@/components/layout/TopBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent } from "@/components/ui/card";
import { Empty } from "@/components/features/common/Empty";
import { LibraryBig, FolderTree } from "lucide-react";

export function Library() {
  return (
    <>
      <TopBar title="资料库" subtitle="跨项目附件与文档" />
      <ScrollArea className="flex-1">
        <div className="mx-auto max-w-5xl space-y-4 p-6">
          <Card>
            <CardContent className="p-8">
              <Empty
                icon={<LibraryBig className="h-10 w-10" />}
                title="资料库即将上线"
                desc="支持项目内附件、跨项目全局搜索、图片/PDF 缩略图预览。计划于 M2 任务台迭代中实现。"
              />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-xs text-muted-foreground">
              <p className="mb-1 flex items-center gap-1 font-medium text-foreground">
                <FolderTree className="h-3.5 w-3.5 text-primary" />
                设计草图
              </p>
              <p>
                物理路径：<span className="text-mono">{`{存档根目录}/{项目名}/资料/{分类}/`}</span>
              </p>
              <p>
                任务附件：<span className="text-mono">{`{存档根目录}/{项目名}/任务附件/{任务ID_标题}/`}</span>
              </p>
            </CardContent>
          </Card>
        </div>
      </ScrollArea>
    </>
  );
}
