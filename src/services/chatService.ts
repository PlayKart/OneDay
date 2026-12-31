// src/services/chatService.ts

import { apiClient, getValidAuthToken } from "../api/client";
import { keysToCamel } from "../utils/camelCase";
import { getLocalCalendarDate } from "../utils/streakUtils";
import { BACKEND_URL } from "../constants";
import { ChatSession, ChatMessage } from "../types";
import { safeArray } from "../utils";

export interface ChatSendResult {
  type?: string;
  status?: string;
  intent?: string;
  actionId?: string;
  habit_id?: string;
  habitId?: string;
  habit?: any;
  reply: string;
  title?: string;
  messages?: ChatMessage[];
  sessionId?: string;
  preview?: any;
  action?: string;
  actionPayload?: any;
  suggestions?: any[];
  data?: any;
}

export const chatService = {
  async getSessions(signal?: AbortSignal): Promise<ChatSession[]> {
    try {
      const res = await apiClient.get<any>("/api/conversations", { signal });
      const rawData = res.data;
      const list = Array.isArray(rawData)
        ? rawData
        : rawData?.data || rawData?.sessions || rawData?.conversations || [];

      const mapped = safeArray<any>(list).map((s) => {
        const isPinnedVal = Boolean(s.isPinned || s.is_pinned || s.pinned);
        return {
          id: s.id || s.sessionId || s.uuid,
          title: s.title || "",
          isPinned: isPinnedVal,
          is_pinned: isPinnedVal,
          pinned: isPinnedVal,
          isArchived: Boolean(s.isArchived || s.is_archived),
          createdAt: s.createdAt || s.created_at || new Date().toISOString(),
          updatedAt: s.updatedAt || s.updated_at || s.createdAt || s.created_at || new Date().toISOString(),
        };
      });

      mapped.sort((a, b) => {
        const timeA = new Date(a.updatedAt || a.createdAt).getTime();
        const timeB = new Date(b.updatedAt || b.createdAt).getTime();
        return timeB - timeA;
      });

      return mapped;
    } catch (e: any) {
      if (e?.name === "CanceledError" || e?.name === "AbortError") {
        console.log("[chatService] getSessions request cancelled.");
        throw e;
      }
      console.warn("[chatService] Failed to fetch sessions from /api/conversations:", e);
      return [];
    }
  },

  async getMessages(sessionId: string, signal?: AbortSignal): Promise<ChatMessage[]> {
    if (!sessionId) return [];
    try {
      const res = await apiClient.get(`/api/chats`, { params: { sessionId }, signal });
      const rawData = res.data;
      const list = Array.isArray(rawData)
        ? rawData
        : rawData?.data || rawData?.messages || [];
      
      const mapped = safeArray<any>(list).map((m) => ({
        id: m.id || m.messageId || m.message_id || m.uuid || m._id || `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        sessionId: sessionId,
        role: (m.role === "user" ? "user" : "assistant") as "user" | "assistant",
        content: m.content || m.message || m.text || "",
        createdAt: m.createdAt || m.created_at || new Date().toISOString(),
        intent: m.intent || m.data?.intent,
        status: m.status || m.data?.status,
        actionId: m.actionId || m.data?.actionId,
        habit_id: m.habit_id || m.habitId || m.data?.habit_id || m.data?.habitId || m.preview?.habit_id || m.preview?.id,
        habitId: m.habit_id || m.habitId || m.data?.habit_id || m.data?.habitId || m.preview?.habit_id || m.preview?.id,
        preview: m.preview || m.data?.preview || m.habit || m.data?.habit,
        action: m.action || m.data?.action || m.intent || m.data?.intent,
        actionPayload: m.actionPayload || m.data?.actionPayload || m.preview || m.data?.preview,
        suggestions: m.suggestions || m.suggestedReplies || m.suggested_replies || m.quickReplies || m.data?.suggestions || m.data?.suggestedReplies,
        data: m.data,
      }));

      mapped.sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());

      return mapped;
    } catch (e: any) {
      if (e?.name === "CanceledError" || e?.name === "AbortError") {
        console.log(`[chatService] getMessages for ${sessionId} request cancelled.`);
        throw e;
      }
      console.warn(`[chatService] Failed to fetch messages from backend for session ${sessionId}:`, e);
      return [];
    }
  },

  async sendMessage(
    sessionId: string | null | undefined,
    message: string,
    options?: { onDelta?: (text: string) => void }
  ): Promise<{
    type?: string;
    status?: string;
    intent?: string;
    actionId?: string;
    habit_id?: string;
    habitId?: string;
    habit?: any;
    reply: string;
    title?: string;
    messages?: ChatMessage[];
    sessionId?: string;
    preview?: any;
    action?: string;
    actionPayload?: any;
    suggestions?: any[];
    data?: any;
  }> {
    const endpoint = "/api/chat";
    const fullUrl = `${BACKEND_URL}${endpoint}`;
    const payload = {
      message,
      ...(sessionId ? { sessionId, conversationId: sessionId } : {}),
    };

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      "x-local-date": getLocalCalendarDate(),
    };
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (timezone) headers["x-timezone"] = timezone;
    } catch {
      // Timezone is optional.
    }
    try {
      const token = await getValidAuthToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // The backend answers 401 when the token is missing.
    }

    let res: Response;
    try {
      res = await fetch(fullUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
    } catch {
      throw new Error("Could not reach the coach. Check your connection and try again.");
    }

    if (!res.ok) {
      let data: any = null;
      let text = "";
      try {
        text = await res.text();
        data = text ? JSON.parse(text) : null;
      } catch {
        // Keep the raw text for the error below.
      }
      if (data?.action === "DUPLICATE_HABIT" || data?.error?.action === "DUPLICATE_HABIT") {
        return {
          type: "coach_response",
          status: "complete",
          intent: "DUPLICATE_HABIT",
          action: "DUPLICATE_HABIT",
          reply:
            data.message ||
            data.error?.message ||
            "You already have a habit with this name.",
          sessionId: sessionId || undefined,
          data: data?.data || data,
        };
      }
      const err: any = new Error(
        data?.error?.message ||
          (typeof data?.error === "string" ? data.error : data?.message) ||
          (res.status === 401
            ? "Session expired. Please sign in again."
            : res.status === 429
            ? "Too many requests. Wait a moment and try again."
            : "The coach could not answer. Try again.")
      );
      err.response = { data: data ?? text, status: res.status };
      err.status = res.status;
      err.code = data?.code || data?.error?.code;
      err.action = data?.action || data?.error?.action;
      throw err;
    }

    const contentType = (res.headers.get("content-type") || "").toLowerCase();

    if (contentType.includes("text/event-stream") && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let donePayload: any = null;

      const handleFrame = (frame: string) => {
        let event = "message";
        const dataLines: string[] = [];
        for (const line of frame.split("\n")) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLines.push(line.slice(5).replace(/^ /, ""));
        }
        if (dataLines.length === 0) return;
        const rawData = dataLines.join("\n");
        let parsed: any = rawData;
        try {
          parsed = JSON.parse(rawData);
        } catch {
          // A plain string data line is kept as text.
        }
        if (event === "delta") {
          const text = typeof parsed === "string" ? parsed : typeof parsed?.text === "string" ? parsed.text : "";
          if (text) options?.onDelta?.(text);
        } else if (event === "done") {
          donePayload = parsed;
        } else if (event === "error") {
          const err: any = new Error(
            (typeof parsed?.message === "string" && parsed.message) ||
              "The coach could not finish this reply. Try again."
          );
          if (parsed?.code) err.code = parsed.code;
          throw err;
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, "\n");
        let boundary = buffer.indexOf("\n\n");
        while (boundary !== -1) {
          const frame = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          if (frame.trim()) handleFrame(frame);
          boundary = buffer.indexOf("\n\n");
        }
      }
      buffer = (buffer + decoder.decode()).replace(/\r\n/g, "\n");
      if (buffer.trim()) handleFrame(buffer);

      if (donePayload === null) {
        throw new Error("The connection closed before the reply finished. Try again.");
      }
      return buildChatResult(keysToCamel(donePayload), sessionId);
    }

    // Normal JSON reply: same behaviour as before.
    let body: any = null;
    try {
      const text = await res.text();
      body = text ? JSON.parse(text) : null;
    } catch {
      throw new Error("The coach sent an unexpected reply. Try again.");
    }
    try {
      return buildChatResult(keysToCamel(body), sessionId);
    } catch (err: any) {
      if (err?.action === "DUPLICATE_HABIT") {
        return {
          type: "coach_response",
          status: "complete",
          intent: "DUPLICATE_HABIT",
          action: "DUPLICATE_HABIT",
          reply: err?.message || "You already have a habit with this name.",
          sessionId: sessionId || undefined,
          data: body,
        };
      }
      throw err;
    }
  },

  async renameSession(conversationId: string, title: string): Promise<void> {
    try {
      await apiClient.put(`/api/conversation/${conversationId}`, { title });
    } catch (e) {
      console.warn("Rename endpoint failed or not supported natively:", e);
    }
  },

  async pinSession(conversationId: string, isPinned: boolean): Promise<void> {
    const payload = {
      conversationId,
      sessionId: conversationId,
      id: conversationId,
      isPinned,
      pinned: isPinned,
      is_pinned: isPinned,
    };

    let lastError: any = null;

    // 1. Primary endpoint: POST /api/chat/pin
    try {
      await apiClient.post(`/api/chat/pin`, payload);
      return;
    } catch (e: any) {
      lastError = e;
    }

    // 2. Fallback: PUT /api/conversation/:id
    try {
      await apiClient.put(`/api/conversation/${conversationId}`, {
        pinned: isPinned,
        isPinned,
        is_pinned: isPinned,
      });
      return;
    } catch (e: any) {
      lastError = e;
    }

    // 3. Fallback: POST /api/conversations/:id/pin
    try {
      await apiClient.post(`/api/conversations/${conversationId}/pin`, payload);
      return;
    } catch (e: any) {
      lastError = e;
    }

    // Must re-throw if all attempts failed so caller detects API failure
    throw lastError;
  },

  async archiveSession(conversationId: string, isArchived: boolean): Promise<void> {
    try {
      await apiClient.put(`/api/conversation/${conversationId}`, { isArchived });
    } catch (e) {
      console.warn("Archive session endpoint failed:", e);
    }
  },

  async deleteSession(conversationId: string): Promise<void> {
    try {
      await apiClient.delete(`/api/conversation/${conversationId}`);
    } catch (e) {
      console.warn("Delete session endpoint failed:", e);
    }
  },

  async editMessage(editingMessageId: string, content: string): Promise<void> {
    try {
      await apiClient.put(`/api/chat/${editingMessageId}`, { content });
    } catch (e) {
      console.warn("Edit message endpoint failed:", e);
    }
  },

  async deleteMessage(msgId: string): Promise<void> {
    try {
      await apiClient.delete(`/api/chat/${msgId}`);
    } catch (e) {
      console.warn("Delete message endpoint failed:", e);
    }
  },

  async searchChats(query: string): Promise<any> {
    try {
      const res = await apiClient.get(`/api/chat/search`, { params: { q: query } });
      return res.data;
    } catch (e) {
      console.warn("Search chats endpoint failed:", e);
      return [];
    }
  },

  async exportChats(): Promise<any> {
    try {
      const res = await apiClient.get(`/api/chat/export`);
      return res.data;
    } catch (e) {
      console.warn("Export chats endpoint failed:", e);
      return null;
    }
  },

  async saveMessage(sessionId: string, message: { role: string; content: string; id?: string; timestamp?: string }): Promise<void> {
    try {
      await apiClient.post(`/api/chats`, { sessionId, ...message });
    } catch (e) {
      // Graceful fallback
    }
  },
};


function buildChatResult(body: any, sessionId: string | null | undefined): ChatSendResult {
  if (body && (body.action === "DUPLICATE_HABIT" || body.data?.action === "DUPLICATE_HABIT")) {
    const duplicateMsg =
      body.message || body.data?.message || "You already have a habit with this name.";
    return {
      type: "coach_response",
      status: "complete",
      intent: "DUPLICATE_HABIT",
      action: "DUPLICATE_HABIT",
      reply: duplicateMsg,
      sessionId:
        body?.sessionId || body?.session_id || body?.conversationId || sessionId || undefined,
      data: body.data || body,
    };
  }

  if (body && body.success === false) {
    const errMsg =
      body.error?.message ||
      (typeof body.error === "string" ? body.error : body.message || "Backend returned an error");
    const err = new Error(errMsg);
    if (body.action) (err as any).action = body.action;
    throw err;
  }

  const replyText =
    body?.reply ||
    body?.response ||
    body?.message ||
    body?.content ||
    body?.data?.reply ||
    body?.data?.response ||
    body?.data?.message ||
    body?.data?.content ||
    (typeof body === "string" ? body : "");

  const titleText = body?.title || body?.data?.title || body?.session?.title;
  const returnedSessionId =
    body?.sessionId ||
    body?.session_id ||
    body?.session?.id ||
    body?.conversationId ||
    body?.conversation_id;

  const rawType =
    body?.type || body?.data?.type || (body?.intent === "CREATE_HABIT" ? "habit_creation_preview" : "coach_response");
  const rawStatus = body?.status || body?.data?.status || "complete";
  const rawIntent = body?.intent || body?.data?.intent || "NORMAL_COACH";
  const rawAction =
    body?.action || body?.data?.action || body?.action_name || body?.intent_action || rawIntent;
  const rawActionId =
    body?.actionId || body?.data?.actionId || body?.habit?.actionId || body?.preview?.actionId;
  const rawHabitId =
    body?.habit_id ||
    body?.habitId ||
    body?.data?.habit_id ||
    body?.data?.habitId ||
    body?.habit?.id ||
    body?.preview?.id;
  const rawHabit =
    body?.habit ||
    body?.preview ||
    body?.data?.habit ||
    body?.data?.preview ||
    (rawHabitId
      ? { habit_id: rawHabitId, habitId: rawHabitId, name: body?.habit_name || body?.data?.habit_name }
      : undefined);

  const rawSuggestions =
    body?.suggestions ||
    body?.suggestedReplies ||
    body?.suggested_replies ||
    body?.quickReplies ||
    body?.quick_replies ||
    body?.chips ||
    body?.data?.suggestions ||
    body?.data?.suggestedReplies ||
    body?.data?.suggested_replies ||
    body?.data?.quickReplies ||
    body?.data?.chips;

  return {
    type: rawType,
    status: rawStatus,
    intent: rawIntent,
    action: rawAction,
    actionId: rawActionId,
    habit_id: rawHabitId,
    habitId: rawHabitId,
    habit: rawHabit,
    reply: replyText,
    title: titleText,
    messages: body?.messages ? (safeArray<any>(body.messages) as ChatMessage[]) : undefined,
    sessionId: returnedSessionId,
    preview: rawHabit,
    actionPayload: rawHabit,
    suggestions: Array.isArray(rawSuggestions) ? rawSuggestions : undefined,
    data: body?.data,
  };
}
