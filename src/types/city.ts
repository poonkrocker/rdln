export type MusicGenre =
  | 'cuarteto'
  | 'cumbia'
  | 'cachengue'
  | 'rkt'
  | 'guaracha'
  | 'folklore'
  | 'rock_indie';

export type Season = 'verano' | 'otono' | 'invierno' | 'primavera';
export type CityId = 'cordoba' | 'tucuman' | 'santiago_del_estero' | 'moron' | (string & {});

export interface CityEconomy {
  costo_alquiler: number;
  precio_entrada_sugerido: number;
  margen_barra: number;
  costo_seguridad: number;
  riesgo_clausura: number;
  frecuencia_baile_semanal: number;
}

export interface CitySeasonality {
  verano: number;
  otono: number;
  invierno: number;
  primavera: number;
}

export type CityMusicTastes = Partial<Record<MusicGenre, number>>;

export interface CityUiConfig {
  tileset_id: string;
  color_acento: string;
  fondo_principal: string;
}

export interface EventStatEffect {
  plata?: number;
  energia?: number;
  reputacion?: number;
  calle?: number;
  playerHeat?: number;
  hype?: number;
}

export interface EventRequirement {
  calle?: number;
  reputacion?: number;
  escalafon?: number;
  whiteCash?: number;
}

export interface CityEventOption {
  id: string;
  texto: string;
  requisito?: EventRequirement;
  efecto?: EventStatEffect;
  probabilidad_exito?: number;
  exito?: EventStatEffect;
  fallo?: EventStatEffect;
}

export interface CityExclusiveEvent {
  id: string;
  etapa_minima: number;
  titulo: string;
  situacion: string;
  opciones: CityEventOption[];
  chainId?: string;
  chainStage?: number;
}

export interface CityConfig {
  id: CityId;
  nombre: string;
  region: string;
  tagline: string;
  descripcion: string;
  economia: CityEconomy;
  estacionalidad: CitySeasonality;
  gustos_musicales: CityMusicTastes;
  ui: CityUiConfig;
  eventos_exclusivos: CityExclusiveEvent[];
}
