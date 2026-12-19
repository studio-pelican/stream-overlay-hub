export interface NormalizedComment {
  id: string;
  platform: "youtube" | "twitcasting";
  authorName: string;
  authorIcon: string;
  message: string;
  timestamp: number;
  isGift?: boolean;
  giftInfo?: {
    itemName: string;
    itemMp: number;
    itemImage: string;
  };
}

export type Gift = {
  id: string;
  message: string;
  item_image: string;
  item_name: string;
  item_mp: number;
  user_name: string;
  user_screen_name: string;
  createdAt: number;
};
