import { Add, Delete } from "@mui/icons-material";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { fetchWrapper } from "../../utils/api";
import { KNOWN_MODEL_PRICES } from "./knownModelPrices";

// Add or edit an assistant provider and the models it offers. The key field
// is write-only: it shows "•••• last4" for a saved key and sends a key only
// when one is typed (or null after "Remove key"). Mount it only while open, so
// the fields start fresh. `provider` is the saved one, or null for a new one.
const newModel = () => ({
  uid: crypto.randomUUID(), // the React key of its fields
  modelName: "",
  modelLabel: "",
  prices: ["", "", ""],
  reasoningEffort: "",
  vision: true,
});

const modelToForm = (model) => ({
  uid: crypto.randomUUID(),
  modelID: model.modelID,
  modelName: model.modelName,
  modelLabel: model.modelLabel,
  reasoningEffort: model.modelReasoningEffort ?? "",
  vision: Boolean(model.modelVision),
  prices: [model.modelPriceInput, model.modelPriceOutput, model.modelPriceCached].map(
    (price) => (price === null ? "" : String(price)),
  ),
});

// "" is no price; the server rejects anything else that isn't a number
const toPrice = (text) => (text.trim() === "" ? null : Number(text));

const PRICE_FIELDS = ["Input $/M", "Output $/M", "Cached $/M"];
const REASONING_EFFORTS = [
  { value: "", label: "Provider default" },
  { value: "none", label: "None" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "xhigh", label: "Extra high" },
  { value: "max", label: "Max" },
];

export default function ProviderDialog({ provider, canStoreKeys, onClose, onSaved }) {
  const [name, setName] = useState(provider?.providerName ?? "");
  const [kind, setKind] = useState(provider?.providerKind ?? "anthropic");
  const [baseURL, setBaseURL] = useState(provider?.providerBaseURL ?? "");
  const [key, setKey] = useState("");
  const [removeKey, setRemoveKey] = useState(false);
  const [models, setModels] = useState(() => provider?.models.map(modelToForm) ?? [newModel()]);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const changeModel = (index, change) =>
    setModels((current) =>
      current.map((model, i) => (i === index ? { ...model, ...change } : model)),
    );

  // A known model's prices are filled in while its price fields are empty
  const changeModelName = (index, modelName) => {
    const known = KNOWN_MODEL_PRICES[modelName.trim()];
    const noPrices = models[index].prices.every((price) => price === "");
    changeModel(index, {
      modelName,
      ...(known && noPrices
        ? { prices: [known.input, known.output, known.cached].map((price) => (price === null ? "" : String(price))) }
        : {}),
    });
  };

  async function save() {
    setError(null);
    if (models.some((model) => model.prices.some((price) => price.trim() !== "" && Number.isNaN(Number(price))))) {
      setError("Prices must be numbers.");
      return;
    }
    const body = {
      providerName: name,
      providerKind: kind,
      providerBaseURL: baseURL.trim() || null,
      models: models.map((model) => ({
        ...(model.modelID ? { modelID: model.modelID } : {}),
        modelName: model.modelName.trim(),
        modelLabel: model.modelLabel.trim() || model.modelName.trim(),
        modelVision: model.vision,
        modelPriceInput: toPrice(model.prices[0]),
        modelPriceOutput: toPrice(model.prices[1]),
        modelPriceCached: toPrice(model.prices[2]),
        modelReasoningEffort:
          kind === "openai-compatible" ? model.reasoningEffort || null : null,
      })),
    };
    if (key) body.providerKey = key;
    else if (removeKey) body.providerKey = null;
    setSaving(true);
    try {
      await fetchWrapper(
        provider
          ? { method: "PATCH", url: `assistant/providers/${provider.providerID}`, body }
          : { method: "POST", url: "assistant/providers", body },
      );
      await onSaved();
    } catch (saveError) {
      setError(saveError.message);
      setSaving(false);
    }
  }

  const keyPlaceholder = provider?.hasKey && !removeKey ? `•••• ${provider.providerKeyLast4}` : "";

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{provider ? "Edit provider" : "Add provider"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
          <TextField
            select
            label="Kind"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            helperText="OpenAI-compatible covers OpenAI, Ollama and Azure's v1 endpoint; Azure uses the Responses API automatically."
          >
            <MenuItem value="anthropic">Anthropic</MenuItem>
            <MenuItem value="openai-compatible">OpenAI-compatible</MenuItem>
          </TextField>
          <TextField
            label="Base URL"
            value={baseURL}
            onChange={(e) => setBaseURL(e.target.value)}
            required={kind === "openai-compatible"}
            placeholder={kind === "anthropic" ? "Default" : "https://api.openai.com/v1"}
          />
          <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
            <TextField
              label="API key"
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder={keyPlaceholder}
              disabled={!canStoreKeys}
              helperText={
                canStoreKeys
                  ? removeKey
                    ? "The key will be removed."
                    : "Only sent when you type one. Leave it empty for a server without a key (Ollama)."
                  : "Set ASSISTANT_SECRET_KEY on the server to store keys."
              }
              sx={{ flexGrow: 1 }}
            />
            {provider?.hasKey && !removeKey && (
              <Button sx={{ mt: 1 }} onClick={() => { setRemoveKey(true); setKey(""); }}>
                Remove key
              </Button>
            )}
          </Stack>
          <Typography variant="subtitle2" component="h3">
            Models
          </Typography>
          {models.map((model, index) => (
            <Stack key={model.uid} spacing={1} role="group" aria-label={`Model ${index + 1}`}>
              <Stack direction="row" spacing={1}>
                <TextField
                  size="small"
                  label="Model name"
                  value={model.modelName}
                  onChange={(e) => changeModelName(index, e.target.value)}
                  required
                  sx={{ flex: 1 }}
                />
                <TextField
                  size="small"
                  label="Label"
                  value={model.modelLabel}
                  onChange={(e) => changeModel(index, { modelLabel: e.target.value })}
                  placeholder={model.modelName}
                  sx={{ flex: 1 }}
                />
                <IconButton
                  aria-label={`Remove model ${index + 1}`}
                  onClick={() => setModels((current) => current.filter((_, i) => i !== index))}
                >
                  <Delete />
                </IconButton>
              </Stack>
              <Stack direction="row" spacing={1}>
                {PRICE_FIELDS.map((label, priceIndex) => (
                  <TextField
                    key={label}
                    size="small"
                    label={label}
                    value={model.prices[priceIndex]}
                    onChange={(e) =>
                      changeModel(index, {
                        prices: model.prices.map((price, i) => (i === priceIndex ? e.target.value : price)),
                      })
                    }
                    slotProps={{ htmlInput: { inputMode: "decimal" } }}
                    sx={{ flex: 1 }}
                  />
                ))}
              </Stack>
              <FormControlLabel
                label="Accepts images"
                control={
                  <Switch
                    checked={model.vision}
                    onChange={(e) => changeModel(index, { vision: e.target.checked })}
                  />
                }
              />
              {kind === "openai-compatible" && (
                <TextField
                  select
                  size="small"
                  label="Reasoning effort"
                  value={model.reasoningEffort}
                  onChange={(e) => changeModel(index, { reasoningEffort: e.target.value })}
                  helperText="Provider defaults and supported levels vary by model."
                >
                  {REASONING_EFFORTS.map((effort) => (
                    <MenuItem key={effort.value} value={effort.value}>
                      {effort.label}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            </Stack>
          ))}
          <Button startIcon={<Add />} onClick={() => setModels((current) => [...current, newModel()])} sx={{ alignSelf: "flex-start" }}>
            Add model
          </Button>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            Prices are dollars per million tokens and give the cost estimate in the chat; leave them empty to show token counts only.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
