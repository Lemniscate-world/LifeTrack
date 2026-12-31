import { useState } from 'react';
import type { ChaosDimension } from '../types';
import {
  addChaosDimension,
  getDefaultChaosDimensions,
  getHiddenChaosDimensions,
  removeChaosDimension,
  renameChaosDimension,
  restoreChaosDimension,
} from '../store';
import { getDimensionAccent } from '../chaosDimensions';
import Icon from './Icon';

interface Props {
  dimensions: ChaosDimension[];
  onClose: () => void;
}

function DimensionRow({ dim, isDefault }: { dim: ChaosDimension; isDefault: boolean }) {
  const [name, setName] = useState(dim.name);
  const [error, setError] = useState('');

  const save = () => {
    if (!name.trim()) {
      setError('Le nom ne peut pas être vide.');
      return;
    }
    if (!renameChaosDimension(dim.id, name)) {
      setError('Ce nom est déjà utilisé.');
      return;
    }
    setError('');
  };

  const remove = () => {
    if (!isDefault && typeof window !== 'undefined' && !window.confirm(
      `Supprimer la dimension « ${dim.name} » ? Ses principes, routines et événements liés seront aussi supprimés.`,
    )) return;
    removeChaosDimension(dim.id);
  };

  const dirty = name.trim() !== dim.name && name.trim().length > 0;

  return (
    <li className="chaos-dim-row">
      <div className="chaos-dim-row-main">
        <span className="chaos-dim-dot" style={{ background: getDimensionAccent(dim.id) }} aria-hidden="true" />
        <input
          className="chaos-dim-input"
          value={name}
          maxLength={60}
          onChange={(e) => { setName(e.target.value); setError(''); }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              save();
            }
          }}
          aria-label={`Nom de la dimension ${dim.name}`}
        />
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={save}
          disabled={!dirty}
          title={dirty ? 'Enregistrer le nouveau nom' : 'Nom inchangé'}
        >
          Enregistrer
        </button>
        <button
          type="button"
          className="btn btn-sm btn-ghost chaos-dim-remove"
          onClick={remove}
          title={isDefault
            ? 'Masquer cette dimension (restaurable plus bas)'
            : 'Supprimer définitivement cette dimension et son contenu'}
        >
          {isDefault ? 'Masquer' : 'Supprimer'}
        </button>
      </div>
      {error && <p className="chaos-dim-error" role="alert">{error}</p>}
    </li>
  );
}

/**
 * Dimension manager: rename/add/remove dimensions and restore hidden defaults.
 * Default dimensions are hidden (never lost); custom ones are deleted with
 * their principles/routines/boosts/events after confirmation.
 */
export default function ChaosDimensionManager({ dimensions, onClose }: Props) {
  const [newName, setNewName] = useState('');
  const [addError, setAddError] = useState('');
  const hidden = getHiddenChaosDimensions();
  const defaultIds = new Set(getDefaultChaosDimensions().map((d) => d.id));

  const add = () => {
    if (!newName.trim()) return;
    const created = addChaosDimension(newName);
    if (!created) {
      setAddError('Nom vide ou déjà utilisé.');
      return;
    }
    setNewName('');
    setAddError('');
  };

  return (
    <section className="chaos-dim-manager" aria-labelledby="chaos-dim-manager-title">
      <div className="chaos-dim-manager-head">
        <div>
          <h3 id="chaos-dim-manager-title"><Icon name="layers" size={16} /> Gérer les dimensions</h3>
          <p>Renomme, ajoute ou supprime tes dimensions Chaos. Les noms sont enregistrés dans tes données.</p>
        </div>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>Fermer</button>
      </div>

      {dimensions.length === 0 ? (
        <p className="chaos-dim-manager-empty">Toutes les dimensions sont masquées. Ajoute-en une ou restaure-en une ci-dessous.</p>
      ) : (
        <ul className="chaos-dim-manager-list">
          {dimensions.map((dim) => (
            <DimensionRow key={`${dim.id}:${dim.name}`} dim={dim} isDefault={defaultIds.has(dim.id)} />
          ))}
        </ul>
      )}

      {hidden.length > 0 && (
        <div className="chaos-dim-manager-hidden">
          <span className="chaos-dim-manager-label">Dimensions masquées</span>
          <div className="chaos-dim-hidden-chips">
            {hidden.map((dim) => (
              <button
                key={dim.id}
                type="button"
                className="chaos-dim-restore-chip"
                onClick={() => restoreChaosDimension(dim.id)}
                title={`Restaurer la dimension « ${dim.name} »`}
              >
                <span className="chaos-dim-dot" style={{ background: getDimensionAccent(dim.id) }} aria-hidden="true" />
                {dim.name} <span aria-hidden="true">↺</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <form
        className="chaos-dim-manager-add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          className="chaos-dim-input"
          placeholder="Nouvelle dimension (ex. Créativité)"
          value={newName}
          maxLength={60}
          onChange={(e) => { setNewName(e.target.value); setAddError(''); }}
          aria-label="Nom de la nouvelle dimension"
        />
        <button type="submit" className="btn btn-sm btn-primary" disabled={!newName.trim()}>
          + Ajouter
        </button>
      </form>
      {addError && <p className="chaos-dim-error" role="alert">{addError}</p>}
      <p className="chaos-dim-manager-note">
        Les dimensions par défaut masquées restent restaurables. Supprimer une dimension personnalisée retire aussi ses principes, routines et événements.
      </p>
    </section>
  );
}
