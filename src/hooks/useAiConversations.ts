/**
 * AI 对话相关 TanStack Query hooks（v2.11.0 T-3005）
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type {
  AiConversation,
  AiConversationInput,
  AiConversationMeta,
  AiConversationUpdate,
  AiConversationWithMeta,
  AiMessage,
  AiMessageInput,
} from "@/types/ai";

const QK = {
  list: ["ai-conversation-list"] as const,
  meta: ["ai-conversation-meta"] as const,
  messages: (id: string) => ["ai-conversation-messages", id] as const,
};

/**
 * 列出所有会话（带元信息：消息数 + 最后 user 预览）
 */
export function useConversations(includeArchived = false) {
  return useQuery({
    queryKey: [...QK.list, includeArchived],
    queryFn: () =>
      call<AiConversationWithMeta[]>("ai_conversation_list", {
        includeArchived,
      }),
    staleTime: 5_000,
  });
}

/**
 * 元信息（压缩阈值等）
 */
export function useConversationMeta() {
  return useQuery({
    queryKey: QK.meta,
    queryFn: () => call<AiConversationMeta>("ai_conversation_meta"),
    staleTime: Infinity,
  });
}

/**
 * 加载某会话的全部消息
 */
export function useConversationMessages(id: string | null) {
  return useQuery({
    queryKey: id ? QK.messages(id) : ["ai-conversation-messages", "empty"],
    queryFn: () => call<AiMessage[]>("ai_conversation_messages", { id: id! }),
    enabled: !!id,
    staleTime: 1_000,
  });
}

/**
 * 新建会话
 */
export function useCreateConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { title?: string; provider?: string }) =>
      call<AiConversation>("ai_conversation_create", {
        title: input.title ?? null,
        provider: input.provider ?? null,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.list });
    },
  });
}

/**
 * 重命名
 */
export function useRenameConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; title: string }) =>
      call<AiConversation>("ai_conversation_rename", input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.list });
    },
  });
}

/**
 * 删除（级联删消息）
 */
export function useDeleteConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("ai_conversation_delete", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.list });
    },
  });
}

/**
 * 归档 / 取消归档
 */
export function useArchiveConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; archived: boolean }) =>
      call<AiConversation>("ai_conversation_archive", input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.list });
    },
  });
}

/**
 * 追加消息（一般由 ai_chat 内部持久化，前端无需主动调）
 */
export function useAppendMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; msg: AiMessageInput }) =>
      call<AiMessage>("ai_conversation_append_message", input),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: QK.messages(vars.id) });
      qc.invalidateQueries({ queryKey: QK.list });
    },
  });
}

/**
 * 删除单条消息
 */
export function useDeleteMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; conversationId: string }) =>
      call<void>("ai_conversation_delete_message", { id: input.id }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: QK.messages(vars.conversationId) });
      qc.invalidateQueries({ queryKey: QK.list });
    },
  });
}
