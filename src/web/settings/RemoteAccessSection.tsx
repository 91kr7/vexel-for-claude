import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { Spinner } from '../feedback/ProgressIndicator';
import {
  CERTIFICATE_URL,
  type CertificateNotice,
  createRemoteCertificate,
  loadRemoteAccess,
  type RemoteAccessField,
  type RemoteAccessReasons,
  type RemoteAccessSaveResult,
  type RemoteAccessSettings,
  type RemoteAccessValues,
  saveRemoteAccess,
  switchRemoteAccess,
} from './remote-access-client';

const FIELD_NAMES: Record<RemoteAccessField, string> = {
  port: 'port',
  username: 'username',
  password: 'password',
  publicAddress: 'public address',
};
const CERTIFICATE_NOTICES: Record<CertificateNotice, string> = {
  ending: 'The certificate ends in less than 30 days.',
  expired: 'The certificate has expired.',
  unreadable: 'The saved certificate cannot be read.',
};
const IPHONE_STEPS = [
  'Send the file to the iPhone, for example with AirDrop or by email.',
  'Open the file on the iPhone and allow the profile download.',
  'Open Settings → General → VPN & Device Management, choose the Vexel for Claude profile and tap Install.',
  'Open Settings → General → About → Certificate Trust Settings and turn on Vexel for Claude.',
];
const ANDROID_STEPS = [
  'Send the file to the Android phone, for example by email.',
  'Open the Android settings, search for "CA certificate", choose to install a CA certificate and select the file.',
  'Open the address of Vexel in Chrome.',
  'Open the menu of Chrome, choose "Install app" or "Add to Home screen", and confirm the installation.',
];
const EMPTY: RemoteAccessValues = { port: '', username: '', password: '', publicAddress: '' };

function savedValues(settings: RemoteAccessSettings): RemoteAccessValues {
  return {
    port: settings.port === null ? '' : String(settings.port),
    username: settings.username,
    password: '',
    publicAddress: settings.publicAddress,
  };
}

function isEdited(values: RemoteAccessValues, saved: RemoteAccessValues): boolean {
  return (Object.keys(saved) as RemoteAccessField[]).some((field) => values[field] !== saved[field]);
}

function lockReason(settings: RemoteAccessSettings, edited: boolean): string | undefined {
  if (settings.enabled) return undefined;
  if (edited) return 'Save your changes before you turn on remote access.';
  if (settings.missing.length === 0) return undefined;
  return `Before you turn on remote access, save the missing values: ${settings.missing.map((field) => FIELD_NAMES[field]).join(', ')}.`;
}

function StatusLine({ settings }: { settings: RemoteAccessSettings }) {
  return (
    <p className="remote-access-status" role="status">
      {settings.status === 'off' && 'Off'}
      {settings.status === 'not_active' && `Not active: ${settings.reason}`}
      {settings.status === 'active' && `Active: ${settings.address}`}
    </p>
  );
}

interface FieldProps {
  label: string;
  value: string;
  reason?: string;
  disabled: boolean;
  readOnly: boolean;
  onChange: (value: string) => void;
  type?: 'text' | 'password';
  autoComplete?: string;
  inputMode?: 'numeric';
  state?: ReactNode;
  help?: string;
}

function Field({ label, value, reason, disabled, readOnly, onChange, type = 'text', autoComplete = 'off', inputMode, state, help }: FieldProps) {
  const id = useId();
  const describedBy = [state !== undefined && `${id}-state`, help !== undefined && `${id}-help`, reason !== undefined && `${id}-reason`]
    .filter(Boolean)
    .join(' ');
  return (
    <>
      <div className="field">
        <div className="remote-access-label-row">
          <label className="field-label" htmlFor={id}>
            {label}
          </label>
          {state !== undefined && (
            <span className="remote-access-password-state" id={`${id}-state`}>
              {state}
            </span>
          )}
        </div>
        <input
          id={id}
          className="field-input"
          type={type}
          autoComplete={autoComplete}
          inputMode={inputMode}
          spellCheck={false}
          value={value}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={reason === undefined ? undefined : true}
          aria-describedby={describedBy || undefined}
          onChange={(event) => onChange(event.target.value)}
        />
        {help !== undefined && (
          <p className="remote-access-hint" id={`${id}-help`}>
            {help}
          </p>
        )}
      </div>
      {reason !== undefined && (
        <div id={`${id}-reason`}>
          <ErrorMessage>{reason}</ErrorMessage>
        </div>
      )}
    </>
  );
}

function PhoneSteps({ phone, steps }: { phone: string; steps: string[] }) {
  const id = useId();
  return (
    <>
      <p className="remote-access-status" id={id}>
        {phone}
      </p>
      <ol className="remote-access-steps" aria-labelledby={id}>
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </>
  );
}

interface CertificatePartProps {
  settings: RemoteAccessSettings | null;
  creating: boolean;
  onCreate: () => void;
}

function CertificatePart({ settings, creating, onCreate }: CertificatePartProps) {
  const notice = settings?.certificateNotice;
  const canSave = settings !== null && (notice === undefined || notice === 'ending');
  return (
    <>
      <h4 className="remote-access-heading">Certificate for iPhone and Android</h4>
      {notice !== undefined && (
        <>
          <p className="remote-access-status">
            {CERTIFICATE_NOTICES[notice]} Create a new one, save it and repeat the steps below. An iPhone or an Android phone can
            connect again only after these steps.
          </p>
          <button type="button" className="button-neutral remote-test-button" aria-busy={creating || undefined} onClick={onCreate}>
            {creating && <Spinner />}
            Create New Certificate
          </button>
        </>
      )}
      {canSave && (
        <a className="button-neutral remote-test-button remote-access-download" href={CERTIFICATE_URL} download="vexel-for-claude.cer">
          Save Certificate
        </a>
      )}
      <PhoneSteps phone="iPhone" steps={IPHONE_STEPS} />
      <PhoneSteps phone="Android" steps={ANDROID_STEPS} />
    </>
  );
}

export function RemoteAccessSection() {
  const [settings, setSettings] = useState<RemoteAccessSettings | null>(null);
  const [values, setValues] = useState<RemoteAccessValues>(EMPTY);
  const [reasons, setReasons] = useState<RemoteAccessReasons>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'switch' | 'certificate' | null>(null);
  const mounted = useRef(true);
  const requests = useRef(0);
  const hintId = useId();

  useEffect(() => {
    mounted.current = true;
    void loadRemoteAccess().then((result) => {
      if (!mounted.current) return;
      if (result.status === 'failed') {
        setError('Could not load the remote access settings.');
        return;
      }
      setSettings(result.settings);
      setValues(savedValues(result.settings));
    });
    return () => {
      mounted.current = false;
    };
  }, []);

  const loading = settings === null;
  const edited = settings !== null && isEdited(values, savedValues(settings));
  const lock = settings === null ? undefined : lockReason(settings, edited);

  const change = (field: RemoteAccessField) => (value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setReasons((current) => ({ ...current, [field]: undefined }));
  };

  const send = (action: 'save' | 'switch' | 'certificate', request: () => Promise<RemoteAccessSaveResult>, failure: string) => {
    if (busy !== null) return;
    setBusy(action);
    setError(null);
    const requestNumber = ++requests.current;
    // What the backend did before the failure is not known. A newer request gives newer settings.
    const reload = async () => {
      const result = await loadRemoteAccess();
      if (mounted.current && requests.current === requestNumber && result.status === 'loaded') setSettings(result.settings);
    };
    void request().then((result) => {
      if (!mounted.current) return;
      setBusy(null);
      if (result.status === 'failed') {
        setError(failure);
        if (action !== 'certificate') void reload();
      } else if (result.status === 'refused') {
        setReasons(result.reasons);
      } else {
        setSettings(result.settings);
        if (action === 'save') {
          setReasons({});
          setValues(savedValues(result.settings));
        }
      }
    });
  };

  const save = () => send('save', () => saveRemoteAccess(values), 'Could not save the settings. Try again.');
  const flip = () => {
    if (settings) send('switch', () => switchRemoteAccess(!settings.enabled), 'Could not change remote access. Try again.');
  };

  const createCertificate = () => send('certificate', createRemoteCertificate, 'Could not create the certificate. Try again.');

  const fieldProps = (field: RemoteAccessField) => ({
    value: values[field],
    reason: reasons[field],
    disabled: loading,
    readOnly: busy === 'save',
    onChange: change(field),
  });

  return (
    <section className="sound-card">
      <button
        type="button"
        role="switch"
        aria-checked={settings?.enabled ?? false}
        aria-busy={busy === 'switch' || undefined}
        aria-describedby={lock === undefined ? undefined : hintId}
        className="sound-switch"
        disabled={loading || lock !== undefined}
        onClick={flip}
      >
        <span className="sound-switch-label">Allow remote access</span>
        <span className="sound-switch-track" aria-hidden="true">
          <span className="sound-switch-knob" />
        </span>
      </button>
      <div className="remote-fields">
        {lock !== undefined && (
          <p className="remote-access-hint" id={hintId}>
            {lock}
          </p>
        )}
        {settings && <StatusLine settings={settings} />}
        <Field label="Port" inputMode="numeric" help="Vexel opens this port on this PC." {...fieldProps('port')} />
        <Field label="Username" {...fieldProps('username')} />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          state={settings === null ? undefined : settings.passwordSet ? 'Password set' : 'No password set'}
          {...fieldProps('password')}
        />
        <Field label="Public address" {...fieldProps('publicAddress')} />
        {settings !== null && settings.port !== null && (
          <p className="remote-access-hint">
            {`Forward a port of the router to port ${settings.port} of this PC. If the router uses another port, open the address with that port.`}
          </p>
        )}
        <button
          type="button"
          className="button-neutral remote-test-button"
          disabled={loading}
          aria-busy={busy === 'save' || undefined}
          onClick={save}
        >
          {busy === 'save' && <Spinner />}
          Save
        </button>
        {error !== null && <ErrorMessage>{error}</ErrorMessage>}
        <CertificatePart settings={settings} creating={busy === 'certificate'} onCreate={createCertificate} />
      </div>
    </section>
  );
}
