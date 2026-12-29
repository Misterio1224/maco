import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Pencil, Plus, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { MACO_CONFIG } from '../lib/firebase';
import { createZone, deleteZone, updateZone } from '../lib/firestoreService';
import {
  RISK_LEVEL_COLORS,
  RISK_LEVEL_LABELS,
  type CriminalZone,
  type RiskLevel,
  type UserProfile,
} from '../types/models';
import { Modal } from './Modal';
import { ConfirmModal } from './ConfirmModal';

interface CriminalZonesViewProps {
  user: UserProfile;
  zones: CriminalZone[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const EMPTY_FORM = {
  name: '',
  locationLabel: '',
  latitude: String(MACO_CONFIG.defaultLat),
  longitude: String(MACO_CONFIG.defaultLng),
  riskLevel: 'MODERE' as RiskLevel,
  aggregatedIncidents: '0',
  mainCategory: '',
  referencePeriod: 'T1–T4 2026',
  description: '',
};

export function CriminalZonesView({
  user,
  zones,
  onRefresh,
  onNotify,
}: CriminalZonesViewProps) {
  const canManage = user.role === 'ADMIN' || user.role === 'DIRECTOR';
  const mapRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [riskFilter, setRiskFilter] = useState<string>('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CriminalZone | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CriminalZone | null>(null);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return zones.filter((z) => {
      if (riskFilter !== 'ALL' && z.riskLevel !== riskFilter) return false;
      if (q) {
        const hay = `${z.name} ${z.locationLabel} ${z.mainCategory ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [zones, searchTerm, riskFilter]);

  const totalIncidents = useMemo(
    () => filtered.reduce((sum, z) => sum + z.aggregatedIncidents, 0),
    [filtered],
  );

  // Initialisation de la carte Leaflet centrée sur la MACO (Ouagadougou)
  useEffect(() => {
    if (!mapRef.current || leafletMapRef.current) return;
    const map = L.map(mapRef.current, {
      center: [MACO_CONFIG.defaultLat, MACO_CONFIG.defaultLng],
      zoom: 12,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    // Repère officiel de la MACO
    L.circleMarker([MACO_CONFIG.defaultLat, MACO_CONFIG.defaultLng], {
      radius: 9,
      color: '#0F172A',
      weight: 2,
      fillColor: '#1D4ED8',
      fillOpacity: 0.9,
    })
      .addTo(map)
      .bindPopup(
        `<strong>${MACO_CONFIG.establishmentName}</strong><br/>Repère central (${MACO_CONFIG.defaultLat}, ${MACO_CONFIG.defaultLng})`,
      );

    layerGroupRef.current = L.layerGroup().addTo(map);

    if (canManage) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        setEditing(null);
        setForm({
          ...EMPTY_FORM,
          latitude: e.latlng.lat.toFixed(5),
          longitude: e.latlng.lng.toFixed(5),
        });
        setFormOpen(true);
      });
    }

    leafletMapRef.current = map;
    return () => {
      map.remove();
      leafletMapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [canManage]);

  // Mise à jour dynamique des marqueurs anonymisés
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    for (const z of filtered) {
      const color = RISK_LEVEL_COLORS[z.riskLevel];
      const radius = Math.min(26, Math.max(8, 7 + Math.sqrt(z.aggregatedIncidents) * 2));
      L.circleMarker([z.latitude, z.longitude], {
        radius,
        color,
        weight: 2,
        fillColor: color,
        fillOpacity: 0.35,
      })
        .addTo(group)
        .bindPopup(
          `<div style="font-size:12px;line-height:1.4">
            <strong>${z.name}</strong><br/>
            <span>${z.locationLabel}</span><br/>
            <span>Risque : <strong>${RISK_LEVEL_LABELS[z.riskLevel]}</strong></span><br/>
            <span>Incidents agrégés : <strong>${z.aggregatedIncidents}</strong></span>
            ${z.mainCategory ? `<br/><span>Dominante : ${z.mainCategory}</span>` : ''}
          </div>`,
        );
    }
  }, [filtered]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (zone: CriminalZone) => {
    setEditing(zone);
    setForm({
      name: zone.name,
      locationLabel: zone.locationLabel,
      latitude: String(zone.latitude),
      longitude: String(zone.longitude),
      riskLevel: zone.riskLevel,
      aggregatedIncidents: String(zone.aggregatedIncidents),
      mainCategory: zone.mainCategory ?? '',
      referencePeriod: zone.referencePeriod ?? '',
      description: zone.description ?? '',
    });
    setFormOpen(true);
  };

  const focusZoneOnMap = (zone: CriminalZone) => {
    leafletMapRef.current?.setView([zone.latitude, zone.longitude], 14, { animate: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(form.latitude);
    const lng = Number(form.longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      onNotify('error', 'Coordonnées GPS invalides (latitude -90 à 90, longitude -180 à 180).');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name,
        locationLabel: form.locationLabel,
        latitude: lat,
        longitude: lng,
        riskLevel: form.riskLevel,
        aggregatedIncidents: Math.max(0, Number(form.aggregatedIncidents) || 0),
        mainCategory: form.mainCategory,
        referencePeriod: form.referencePeriod,
        description: form.description,
      };
      if (editing) {
        await updateZone(user, editing.id, payload);
        onNotify('success', 'Zone criminogène mise à jour.');
      } else {
        await createZone(user, payload);
        onNotify('success', 'Nouvelle zone criminogène enregistrée.');
      }
      setFormOpen(false);
      await onRefresh();
    } catch {
      onNotify('error', "Erreur lors de l'enregistrement de la zone.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteZone(user, deleteTarget.id, deleteTarget.name);
      onNotify('success', 'Zone criminogène supprimée.');
      setDeleteTarget(null);
      await onRefresh();
    } catch {
      onNotify('error', 'Suppression refusée.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="relative rounded-2xl overflow-hidden bg-[#0F172A] text-white border border-slate-800">
        <img
          src="/src/assets/images/maco_ouaga_aerial_1798554512098.jpg"
          alt="Vue aérienne de Ouagadougou au crépuscule"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-50"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0F172A] via-[#0F172A]/80 to-[#0F172A]/35"
        />
        <div className="relative z-10 p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-blue-300">Cartographie préventive · {MACO_CONFIG.city}</p>
            <h1 className="text-xl sm:text-2xl font-semibold font-display text-white mt-1">
              Géolocalisation des zones criminogènes
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 mt-1 max-w-xl">
              Données strictement agrégées et anonymisées · Aucune information nominative des détenus n’est exposée.
            </p>
          </div>
          {canManage ? (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-blue-700 cursor-pointer no-print shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Ajouter une zone
            </button>
          ) : null}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center no-print">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Rechercher par nom, localisation ou catégorie…"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
          />
        </div>
        <select
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Tous niveaux de risque</option>
          {(Object.keys(RISK_LEVEL_LABELS) as RiskLevel[]).map((lvl) => (
            <option key={lvl} value={lvl}>
              {RISK_LEVEL_LABELS[lvl]}
            </option>
          ))}
        </select>
        <div className="text-xs text-slate-600 whitespace-nowrap px-2">
          <strong className="tabular-nums text-slate-900">{filtered.length}</strong> zone(s) ·{' '}
          <strong className="tabular-nums text-slate-900">{totalIncidents}</strong> incidents agrégés
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Carte Leaflet */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>Carte interactive — {MACO_CONFIG.city} (repère bleu : MACO)</span>
            {canManage ? <span className="text-slate-400">Cliquez sur la carte pour ajouter une zone</span> : null}
          </div>
          <div ref={mapRef} className="h-[460px] w-full" />
        </div>

        {/* Liste des zones */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col max-h-[504px]">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-700">
            Zones suivies ({filtered.length})
          </div>
          <div className="overflow-y-auto divide-y divide-slate-100 flex-1">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                <ShieldAlert className="w-5 h-5 mx-auto mb-2 text-slate-400" />
                Aucune zone enregistrée pour ce filtre.
              </div>
            ) : (
              filtered.map((z) => (
                <div key={z.id} className="p-4 hover:bg-slate-50/80 transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => focusZoneOnMap(z)}
                      className="text-left cursor-pointer"
                    >
                      <h3 className="text-sm font-medium text-slate-900 hover:text-blue-700">{z.name}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">{z.locationLabel}</p>
                    </button>
                    <span
                      className="text-xs font-semibold whitespace-nowrap"
                      style={{ color: RISK_LEVEL_COLORS[z.riskLevel] }}
                    >
                      {RISK_LEVEL_LABELS[z.riskLevel]}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                    <span>
                      <strong className="tabular-nums text-slate-900">{z.aggregatedIncidents}</strong> incidents · {z.referencePeriod || '—'}
                    </span>
                    {canManage ? (
                      <div className="inline-flex items-center gap-1 no-print">
                        <button
                          type="button"
                          onClick={() => openEdit(z)}
                          title="Modifier"
                          className="p-1 text-slate-500 hover:text-blue-700 rounded cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(z)}
                          title="Supprimer"
                          className="p-1 text-slate-500 hover:text-red-700 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Modifier la zone criminogène' : 'Ajouter une zone criminogène'}
        subtitle="Aucune donnée personnelle ou identifiant de détenu ne doit être saisi ici."
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Nom de la zone *</label>
            <input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Localisation / Arrondissement *</label>
            <input type="text" required value={form.locationLabel} onChange={(e) => setForm({ ...form, locationLabel: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Latitude *</label>
            <input type="number" step="any" required value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Longitude *</label>
            <input type="number" step="any" required value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Niveau de risque *</label>
            <select value={form.riskLevel} onChange={(e) => setForm({ ...form, riskLevel: e.target.value as RiskLevel })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
              {(Object.keys(RISK_LEVEL_LABELS) as RiskLevel[]).map((lvl) => (
                <option key={lvl} value={lvl}>
                  {RISK_LEVEL_LABELS[lvl]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nombre d’incidents agrégés *</label>
            <input type="number" min={0} required value={form.aggregatedIncidents} onChange={(e) => setForm({ ...form, aggregatedIncidents: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Catégorie dominante</label>
            <input type="text" value={form.mainCategory} onChange={(e) => setForm({ ...form, mainCategory: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Période de référence</label>
            <input type="text" value={form.referencePeriod} onChange={(e) => setForm({ ...form, referencePeriod: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Description agrégée</label>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-3 border-t border-slate-200 pt-3">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg cursor-pointer">Annuler</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-blue-800 cursor-pointer disabled:opacity-50">
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Supprimer cette zone criminogène ?"
        description={`La zone "${deleteTarget?.name}" sera retirée de la carte interactive et des statistiques agrégées.`}
        confirmLabel="Supprimer"
        loading={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
