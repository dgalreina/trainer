import { zone } from '../zone';

/** Textos de `components/share-card.tsx`. */
export const shareCard = zone(
  {
    shareWithMyFriends: 'Compartir con mis amigos',
    toShareFirstChoose: 'Para compartir, elige primero tu nombre de usuario en Amigos.',
    sharedYourFriendsSee: (a: string | number) => `Compartido. Tus amigos ven ${a} y pueden guardar una copia. Si lo cambias, ven la versión nueva. Si dejas de compartirlo, las copias que ya hayan guardado se quedan.`,
    yourFriendsWillSee: (a: string | number) => `Tus amigos verán ${a} y podrán guardar una copia.`,
    stopSharing: 'Dejar de compartir',
    share: 'Compartir',
  },
  {
    shareWithMyFriends: 'Share with my friends',
    toShareFirstChoose: 'To share, first choose your username in Friends.',
    sharedYourFriendsSee: (a: string | number) => `Shared. Your friends see ${a} and can save a copy. If you change it, they see the new version. If you stop sharing it, the copies they've already saved stay.`,
    yourFriendsWillSee: (a: string | number) => `Your friends will see ${a} and be able to save a copy.`,
    stopSharing: 'Stop sharing',
    share: 'Share',
  },
);
