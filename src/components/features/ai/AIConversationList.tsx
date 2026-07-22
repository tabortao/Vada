/**
 * AI 对话列表（v2.11.1 T-3008 紧凑布局重构）
 *
 * 之前是左侧 224px 独立列的侧边栏（v2.11.0 T-3005）。
 * 现在改造为「纯内容」组件，适配 Popover 弹层嵌入。
 *
 * **功能**（与 v2.11.0 等价）：
 * - 新建对话
 * - 切换对话（点会话项）
 * - 重命名（每项右侧 ⋯ 菜单）
 * - 归档 / 取消归档（同上）
 * - 删除（含 Dialog 二次确认）
 * - 搜索过滤（按 title 客户端过滤）
 * - 「包含归档」开关
 *
 * **v2.11.1 关键变更**：
 * - 移除 `w-56 flex-shrink-0` 容器，由父组件决定容器尺寸
 * - 新增搜索框（按 title 客户端过滤）
 * - 会话项操作改用 DropdownMenu（⋯ 菜单），替代 hover 显示
 * - 重命名/删除改用 Dialog 弹窗（替代 confirm/原生 input）
 * - 「包含归档」开关 + 计数显示从底部移入顶栏
 * - 新增 `onSelect` / `onNew` 回调，让父组件在切换/新建后自动关闭 Popover
 */
import { useMemo, useState } from "react";
import { Plus, MessageSquare, Archive, ArchiveRestore, Trash2, Edit2, Search, MoreVertical, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import {
  useConversations,
  useCreateConversation,
  useRenameConversation,
  useDeleteConversation,
  useArchiveConversation,
} from "@/hooks/useAiConversations";
import { useAIStore } from "@/stores/feature";
import type { AiConversationWithMeta } from "@/types/ai";

interface AIConversationListProps {
  /** 切换会话回调（父组件可借此关闭 Popover） */
  onSelect?: (id: string) => void;
  /** 新建对话回调 */
  onNew?: (id: string) => void;
  /** 容器 className（外部可覆盖样式） */
  className?: string;
}

export function AIConversationList({ onSelect, onNew, className }: AIConversationListProps) {
  const [includeArchived, setIncludeArchived] = useState(false);
  const [search, setSearch] = useState("");
  const { data: list = [], isLoading } = useConversations(includeArchived);
  const createMut = useCreateConversation();
  const currentId = useAIStore((s) => s.currentConversationId);
  const setCurrentId = useAIStore((s) => s.setCurrentConversationId);
  const setMessages = useAIStore((s) => s.setMessages);

  /** 客户端按 title 过滤 */
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        (c.last_user_preview ?? "").toLowerCase().includes(q),
    );
  }, [list, search]);

  async function handleNewConversation() {
    const conv = await createMut.mutateAsync({});
    setCurrentId(conv.id);
    setMessages([]);
    onNew?.(conv.id);
  }

  function handleSelect(c: AiConversationWithMeta) {
    if (c.id === currentId) {
      onSelect?.(c.id);
      return;
    }
    setCurrentId(c.id);
    // 消息会通过 useConversationMessages 自动加载
    onSelect?.(c.id);
  }

  const activeCount = list.filter((c) => !c.archived).length;

  return (
    <div className={cn("flex h-full w-[360px] flex-col", className)}>
      {/* 顶栏：标题 + 新建按钮 */}
      <div className="flex flex-shrink-0 items-center gap-1.5 border-b border-border px-3 py-2">
        <MessageCircle className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-xs font-medium">对话历史</span>
        <span className="text-[10px] text-muted-foreground">({activeCount})</span>
        <div className="ml-auto">
          <Button
            size="sm"
            variant="default"
            className="h-6 px-2 text-[11px]"
            onClick={handleNewConversation}
            disabled={createMut.isPending}
            data-testid="ai-conv-new"
          >
            <Plus className="mr-1 h-3 w-3" />
            新建
          </Button>
        </div>
      </div>

      {/* 搜索框 */}
      <div className="flex-shrink-0 border-b border-border px-2 py-1.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索对话..."
            className="h-7 pl-7 text-[11px]"
            data-testid="ai-conv-search"
          />
        </div>
      </div>

      {/* 列表 */}
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-0.5 p-1.5">
          {isLoading && (
            <div className="px-2 py-4 text-center text-[11px] text-muted-foreground">加载中...</div>
          )}
          {!isLoading && filtered.length === 0 && (
            <div className="px-2 py-6 text-center text-[11px] text-muted-foreground">
              {search.trim()
                ? "无匹配结果"
                : includeArchived
                  ? "暂无会话"
                  : "尚无会话，点击「新建」开始"}
            </div>
          )}
          {filtered.map((c) => (
            <ConversationItem
              key={c.id}
              conv={c}
              active={c.id === currentId}
              onSelect={() => handleSelect(c)}
            />
          ))}
        </div>
      </ScrollArea>

      {/* 底部：包含归档开关 + 计数 */}
      <div className="flex flex-shrink-0 items-center justify-between border-t border-border px-3 py-1.5 text-[10px] text-muted-foreground">
        <label className="flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => setIncludeArchived(e.target.checked)}
            className="h-3 w-3 cursor-pointer accent-primary"
            data-testid="ai-conv-toggle-archived"
          />
          <span>包含归档</span>
        </label>
        <span>共 {list.length} 个</span>
      </div>
    </div>
  );
}

// =============================================================================
// 单个会话项
// =============================================================================

function ConversationItem({
  conv,
  active,
  onSelect,
}: {
  conv: AiConversationWithMeta;
  active: boolean;
  onSelect: () => void;
}) {
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [draft, setDraft] = useState(conv.title);

  const renameMut = useRenameConversation();
  const deleteMut = useDeleteConversation();
  const archiveMut = useArchiveConversation();
  const setCurrentId = useAIStore((s) => s.setCurrentConversationId);
  const setMessages = useAIStore((s) => s.setMessages);

  function openRename() {
    setDraft(conv.title);
    setRenameOpen(true);
  }

  async function handleSaveRename() {
    const t = draft.trim();
    if (!t || t === conv.title) {
      setRenameOpen(false);
      return;
    }
    await renameMut.mutateAsync({ id: conv.id, title: t });
    setRenameOpen(false);
  }

  async function handleDelete() {
    await deleteMut.mutateAsync(conv.id);
    if (active) {
      setCurrentId(null);
      setMessages([]);
    }
    setDeleteOpen(false);
  }

  async function handleArchive() {
    await archiveMut.mutateAsync({ id: conv.id, archived: !Boolean(conv.archived) });
  }

  return (
    <>
      <div
        className={cn(
          "group relative flex items-center gap-1 rounded-md px-2 py-1.5 text-xs transition-colors",
          active
            ? "bg-primary/15 text-foreground"
            : "text-foreground/80 hover:bg-muted/60",
          conv.archived && "opacity-60",
        )}
        data-testid={`ai-conv-item-${conv.id}`}
      >
        <button
          type="button"
          onClick={onSelect}
          className="flex flex-1 items-center gap-1.5 overflow-hidden text-left"
        >
          <MessageSquare className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="truncate text-[11px] font-medium" title={conv.title}>
              {conv.title}
            </div>
            {conv.last_user_preview && (
              <div
                className="truncate text-[10px] text-muted-foreground"
                title={conv.last_user_preview}
              >
                {conv.last_user_preview}
              </div>
            )}
          </div>
          {conv.archived === 1 && (
            <Archive className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
          )}
        </button>

        {/* 操作菜单触发器（hover 显示） */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={cn(
                "flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground",
                "opacity-0 group-hover:opacity-100",
                "data-[state=open]:opacity-100 data-[state=open]:bg-muted",
              )}
              onClick={(e) => e.stopPropagation()}
              title="更多操作"
              data-testid={`ai-conv-actions-${conv.id}`}
            >
              <MoreVertical className="h-3 w-3" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-32">
            <DropdownMenuItem onSelect={openRename} data-testid={`ai-conv-rename-${conv.id}`}>
              <Edit2 className="h-3 w-3" />
              <span>重命名</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={handleArchive}>
              {conv.archived ? (
                <>
                  <ArchiveRestore className="h-3 w-3" />
                  <span>取消归档</span>
                </>
              ) : (
                <>
                  <Archive className="h-3 w-3" />
                  <span>归档</span>
                </>
              )}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => setDeleteOpen(true)}
              className="text-destructive focus:text-destructive"
              data-testid={`ai-conv-delete-${conv.id}`}
            >
              <Trash2 className="h-3 w-3" />
              <span>删除</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* 重命名 Dialog */}
      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>重命名对话</DialogTitle>
            <DialogDescription>为此对话设置一个新标题</DialogDescription>
          </DialogHeader>
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSaveRename();
            }}
            placeholder="对话标题"
            autoFocus
            data-testid="ai-conv-rename-input"
          />
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setRenameOpen(false)}>
              取消
            </Button>
            <Button size="sm" onClick={handleSaveRename} disabled={renameMut.isPending}>
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除确认 Dialog */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>删除对话</DialogTitle>
            <DialogDescription>
              确定删除「{conv.title}」？此操作不可恢复，对话中的所有消息也会被永久删除。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDeleteOpen(false)}>
              取消
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleDelete}
              disabled={deleteMut.isPending}
            >
              删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
