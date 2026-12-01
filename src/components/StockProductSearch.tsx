import { useEffect, useMemo, useRef, useState } from "react";
import { Autocomplete, Box, Button, CircularProgress, Stack, TextField, Typography } from "@mui/material";
import type { ProductSearchResult } from "../api/productsApi";
import { searchProductIndex } from "../lib/purchaseOrderProductSearch";
import { MAX_SKU_PARTS, normaliseSkuParts } from "../lib/stockProductSearch";
import { useProductIndex } from "./ProductIndexProvider";

type Props = {
  initialQuery?: string;
  initialSkuParts?: string;
  onLocalQueryChange: (query: string) => void;
  onConfirm: (query: string) => void;
  onConfirmParts?: (parts: string[]) => void;
  onClear: () => void;
  onClearParts?: () => void;
};

function initialPartFields(initialSkuParts: string): string[] {
  const parts = initialSkuParts.split(",").map((part) => part.trim()).filter(Boolean);
  return parts.length > 0 ? parts.slice(0, MAX_SKU_PARTS) : [""];
}

type MuiKeyboardEvent = React.KeyboardEvent<HTMLDivElement> & {
  defaultMuiPrevented?: boolean;
};

function productLabel(product: ProductSearchResult): string {
  return `${product.sku ? `[${product.sku}] ` : ""}${product.name}`;
}

export default function StockProductSearch({
  initialQuery = "",
  initialSkuParts = "",
  onLocalQueryChange,
  onConfirm,
  onConfirmParts,
  onClear,
  onClearParts,
}: Props) {
  const { products, loading, error } = useProductIndex();
  const [inputValue, setInputValue] = useState(initialQuery);
  const [acceptedProduct, setAcceptedProduct] = useState<ProductSearchResult | null>(null);
  const [highlightedProduct, setHighlightedProduct] = useState<ProductSearchResult | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [partValues, setPartValues] = useState<string[]>(() => initialPartFields(initialSkuParts));
  const [pendingPartFocus, setPendingPartFocus] = useState<number | null>(null);
  const partInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const activeParts = useMemo(() => normaliseSkuParts(partValues), [partValues]);

  const options = useMemo(
    () => searchProductIndex(products, inputValue),
    [inputValue, products],
  );

  useEffect(() => {
    if (!acceptedProduct && inputValue.trim().length >= 2 && options.length > 0) {
      setOpen(true);
    }
  }, [acceptedProduct, inputValue, options.length]);

  useEffect(() => {
    if (pendingPartFocus === null) return;
    partInputRefs.current[pendingPartFocus]?.focus();
    setPendingPartFocus(null);
  }, [partValues.length, pendingPartFocus]);

  const localFilterValue = (product: ProductSearchResult): string => product.sku || product.name;

  const acceptSuggestion = (product: ProductSearchResult) => {
    setAcceptedProduct(product);
    setHighlightedProduct(product);
    setInputValue(productLabel(product));
    setOpen(false);
    setStatusMessage("Suggestion accepted. Press Enter or Search All Stock to confirm.");
    onLocalQueryChange(localFilterValue(product));
  };

  const clearSearch = () => {
    setInputValue("");
    setAcceptedProduct(null);
    setHighlightedProduct(null);
    setStatusMessage(null);
    setOpen(false);
    setPartValues([""]);
    onLocalQueryChange("");
    onClear();
  };

  const confirmSelection = () => {
    const query = acceptedProduct ? localFilterValue(acceptedProduct) : inputValue.trim();
    if (!query) return;
    onConfirm(query);
    setStatusMessage(`Searching all stock records for ${query}.`);
  };

  const confirmParts = () => {
    if (activeParts.length === 0) return;
    setInputValue("");
    setAcceptedProduct(null);
    setHighlightedProduct(null);
    setOpen(false);
    onLocalQueryChange("");
    onConfirmParts?.(activeParts);
    setStatusMessage(`Searching all stock records for SKU parts ${activeParts.join(", ")}.`);
  };

  const clearParts = () => {
    setPartValues([""]);
    setStatusMessage(null);
    onClearParts?.();
  };

  const handlePartKeyDown = (index: number, event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      confirmParts();
      return;
    }
    const isLast = index === partValues.length - 1;
    if (event.key === "Tab" && !event.shiftKey && isLast && partValues[index].trim() && partValues.length < MAX_SKU_PARTS) {
      event.preventDefault();
      setPartValues((current) => [...current, ""]);
      setPendingPartFocus(index + 1);
    }
  };

  const handleKeyDown = (event: MuiKeyboardEvent) => {
    const productToAccept = highlightedProduct || options[0] || null;

    if (event.key === "Tab" && !acceptedProduct && productToAccept) {
      event.preventDefault();
      event.defaultMuiPrevented = true;
      acceptSuggestion(productToAccept);
      return;
    }

    if (event.key === "Enter" && inputValue.trim()) {
      event.preventDefault();
      event.defaultMuiPrevented = true;
      confirmSelection();
      return;
    }
  };

  return (
    <Stack spacing={0.75}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "flex-start" }}>
        <Autocomplete
          fullWidth
          autoHighlight
          open={open && options.length > 0}
          onOpen={() => setOpen(options.length > 0)}
          onClose={() => setOpen(false)}
          options={options}
          filterOptions={(availableOptions) => availableOptions}
          loading={loading}
          value={acceptedProduct}
          inputValue={inputValue}
          isOptionEqualToValue={(option, value) => option.id === value.id}
          getOptionLabel={productLabel}
          onHighlightChange={(_event, product) => setHighlightedProduct(product)}
          onChange={(_event, product, reason) => {
            if (reason === "clear" || !product) {
              clearSearch();
              return;
            }
            acceptSuggestion(product);
          }}
          onInputChange={(_event, newInputValue, reason) => {
            if (reason !== "input") return;
            setAcceptedProduct(null);
            setInputValue(newInputValue);
            setStatusMessage(null);
            setOpen(newInputValue.trim().length >= 2);
            onLocalQueryChange(newInputValue);
          }}
          onKeyDown={handleKeyDown}
          renderOption={(props, product) => (
            <Box component="li" {...props} key={product.id}>
              <Typography variant="body2">{productLabel(product)}</Typography>
            </Box>
          )}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Search SKU or Product Name"
              error={Boolean(error)}
              helperText={error || statusMessage || "Enter searches the partial term. Tab accepts a suggestion, then Enter searches that exact item."}
              InputProps={{
                ...params.InputProps,
                endAdornment: (
                  <>
                    {loading ? <CircularProgress color="inherit" size={20} /> : null}
                    {params.InputProps.endAdornment}
                  </>
                ),
              }}
            />
          )}
        />
        <Button
          variant="contained"
          onClick={confirmSelection}
          disabled={!inputValue.trim()}
          sx={{ minWidth: 160, mt: { sm: 1 } }}
        >
          Search All Stock
        </Button>
      </Stack>
      <Stack spacing={0.75}>
        <Typography variant="caption" color="text.secondary">
          SKU parts
        </Typography>
        <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" alignItems="center">
          {partValues.map((value, index) => (
            <Stack key={index} direction="row" spacing={0.75} alignItems="center">
              {index > 0 ? (
                <Typography variant="body2" color="text.secondary" aria-hidden="true">-</Typography>
              ) : null}
              <TextField
                size="small"
                label={`Part ${index + 1}`}
                value={value}
                placeholder={index === 0 ? "BSF" : "1020"}
                onChange={(event) => {
                  const nextValue = event.target.value;
                  setPartValues((current) => current.map((part, partIndex) => (partIndex === index ? nextValue : part)));
                  setStatusMessage(null);
                }}
                onKeyDown={(event) => handlePartKeyDown(index, event)}
                inputRef={(element) => {
                  partInputRefs.current[index] = element;
                }}
                inputProps={{ "aria-label": `SKU part ${index + 1}` }}
                sx={{ width: 120 }}
              />
            </Stack>
          ))}
          <Button
            variant="contained"
            onClick={confirmParts}
            disabled={activeParts.length === 0}
            sx={{ minWidth: 140 }}
          >
            Search parts
          </Button>
          {activeParts.length > 0 ? (
            <Button variant="text" onClick={clearParts}>
              Clear parts
            </Button>
          ) : null}
        </Stack>
        <Typography variant="caption" color="text.secondary">
          Tab from a part to add another. Search keeps SKUs that contain every part, in any order. BSF, 1020 and 01 finds BSF-INS-1020-128-BK-01.
        </Typography>
      </Stack>
      {!loading && !error && (
        <Typography variant="caption" color="text.secondary">
          {products.length.toLocaleString()} products and variations available in the global index.
        </Typography>
      )}
    </Stack>
  );
}
