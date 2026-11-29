export type Settings = {
  resolution: "1K" | "2K";
  aspect: "1:1" | "16:9" | "9:16" | "4:3";
  transparent: boolean;
};

export type Message = {
  id: string;
  role: "user" | "assistant";
  text?: string;
  images: string[]; // data URLs
  error?: string;
  pending?: boolean;
};

export type Session = {
  id: string;
  title: string;
  updatedAt: number;
  messages: Message[];
};

export const DEFAULT_SETTINGS: Settings = { resolution: "1K", aspect: "1:1", transparent: false };
