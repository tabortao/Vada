/**
 * 设置数据 hooks（v2.8.0：新增头像上传/清除）
 *
 * 包含：
 * - useSettings          ：读取设置
 * - useUpdateSettings    ：写回完整 settings（patch 用）
 * - useUploadAvatar      ：上传头像（v2.8.0）
 * - useClearAvatar       ：清除头像（v2.8.0）
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { Settings } from "@/types/settings";

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: () => call<Settings>("settings_get"),
    staleTime: 5 * 60 * 1000,
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (settings: Settings) =>
      call<Settings>("settings_update", { settings }),
    onSuccess: (data) => {
      qc.setQueryData(["settings"], data);
    },
  });
}

/**
 * v2.8.0：上传用户头像
 *
 * 流程：调 `avatar_upload` → 复制到 ${data_dir}/avatars/avatar.png →
 *       settings.avatar_path 写入新路径 → 失效 settings 缓存触发刷新
 */
export function useUploadAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sourcePath: string) =>
      call<string>("avatar_upload", { sourcePath }),
    onSuccess: (newPath) => {
      // 乐观更新：直接把缓存里的 avatar_path 改成新路径
      qc.setQueryData<Settings | undefined>(["settings"], (prev) =>
        prev ? { ...prev, avatar_path: newPath } : prev,
      );
    },
  });
}

/**
 * v2.8.0：清除用户头像
 *
 * 流程：调 `avatar_clear` → 删除物理文件 + 清空 settings.avatar_path
 */
export function useClearAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => call<void>("avatar_clear"),
    onSuccess: () => {
      qc.setQueryData<Settings | undefined>(["settings"], (prev) =>
        prev ? { ...prev, avatar_path: null } : prev,
      );
    },
  });
}
