import bay_dark from '../../assets/wallpapers/bay-dark.svg?url';
import bay_light from '../../assets/wallpapers/bay-light.svg?url';
import dawn_dark from '../../assets/wallpapers/dawn-dark.svg?url';
import dawn_light from '../../assets/wallpapers/dawn-light.svg?url';
import grove_dark from '../../assets/wallpapers/grove-dark.svg?url';
import grove_light from '../../assets/wallpapers/grove-light.svg?url';

/** One picture for each theme, so the wallpaper follows light and dark mode by itself. */
export type Wallpaper = { name: string; light: string; dark: string };

export const wallpapers_config = {
	dawn: { name: 'Рассвет', light: dawn_light, dark: dawn_dark },
	bay: { name: 'Залив', light: bay_light, dark: bay_dark },
	grove: { name: 'Роща', light: grove_light, dark: grove_dark },
} satisfies Record<string, Wallpaper>;

export type WallpaperID = keyof typeof wallpapers_config;
