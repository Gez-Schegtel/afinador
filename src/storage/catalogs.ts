// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Fachada de Catálogos Externos (`CatalogManifestV1`, `.zip` local y descarga remota en variante completa).
 */

export {
  connectRemoteCatalogFromJson,
  deleteCatalogSource,
  entryFromCatalogSong,
  importCatalogZipPackage,
  listCatalogSources,
  toggleCatalogSource,
} from './catalogs-local';
export {
  MAX_CATALOG_JSON_BYTES,
  MAX_REMOTE_CHORDPRO_BYTES,
  MAX_REMOTE_SCORE_BYTES,
  downloadCatalogSongOffline,
  downloadEntireCatalogOffline,
  fetchRemoteCatalog,
  readResponseWithLimit,
} from './catalogs-remote';
