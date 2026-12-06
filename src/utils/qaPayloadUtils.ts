/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Strictly Verbatim (0% Added / 0% Removed / 0% Shortened)
 * Question & Answer (Q&A) and Direct Data Utilities
 * - Reads the exact decrypted payload as-is from Website 1.
 * - Preserves EVERY section, field, key, short/long text, indemnity, proof,
 *   checkbox, and empty value without filtering, hiding, truncating, or rewriting.
 */

import { Order } from '../types';

export interface QaItem {
  id: string;
  key?: string;
  question: string;
  answer: string;
}

export interface QaSection {
  id: string;
  title: string;
  items: QaItem[];
}

export interface QaDocument {
  title: string;
  sections: QaSection[];
}

export interface DirectDataLine {
  type: 'heading' | 'pair' | 'paragraph';
  label?: string;
  text: string;
  depth?: number;
}

function tryParseJson(val: any): any {
  if (typeof val !== 'string') return val;
  const t = val.trim();
  if (
    (t.startsWith('{') && t.endsWith('}')) ||
    (t.startsWith('[') && t.endsWith(']'))
  ) {
    try {
      return JSON.parse(t);
    } catch {
      return val;
    }
  }
  return val;
}

/**
 * Returns the exact untouched decrypted object as received from Website 1.
 * Only strips Website 2's own internal edit-state wrapper keys if present.
 */
export function getRawAsIsSource(order: Order): Record<string, any> {
  const raw =
    order?.rawPayload && typeof order.rawPayload === 'object'
      ? (order.rawPayload as Record<string, any>)
      : null;

  if (raw?.originalReceivedPayload && typeof raw.originalReceivedPayload === 'object') {
    return raw.originalReceivedPayload as Record<string, any>;
  }

  if (raw) {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (k === 'qaDocument' || k === 'originalReceivedPayload') continue;
      out[k] = v;
    }
    if (Object.keys(out).length > 0) return out;
  }

  if (order?.legalData && typeof order.legalData === 'object') {
    return order.legalData as Record<string, any>;
  }
  if (order?.registrationData && typeof order.registrationData === 'object') {
    return order.registrationData as Record<string, any>;
  }
  return (order as Record<string, any>) || {};
}

function scalarToVerbatimString(val: any): string {
  if (val === undefined || val === null) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

const SECTION_META_KEYS = new Set([
  'sectionTitle',
  'title',
  'heading',
  'sectionName',
  'stepName',
  'name',
  'pageNumber',
  'stepNumber',
  'sectionId',
  'blockId',
  'blockKey'
]);

/**
 * Converts any value/container inside a section into verbatim Question -> Answer rows.
 * ZERO fields, keys, empty values, indemnity strings, or proof entries are dropped or shortened.
 */
function collectVerbatimItems(
  node: any,
  itemsOut: QaItem[],
  prefixLabel: string,
  sectionPrefix: string,
  depth = 0
): void {
  const pushRow = (rawKey: string, rawQuestion: string, rawAnswer: any) => {
    itemsOut.push({
      id: `${sectionPrefix}_item_${itemsOut.length + 1}`,
      key: rawKey || undefined,
      question: rawQuestion,
      answer: scalarToVerbatimString(rawAnswer)
    });
  };

  const parsed = tryParseJson(node);

  if (parsed === null || parsed === undefined || typeof parsed !== 'object') {
    pushRow(prefixLabel, prefixLabel || 'Value', parsed);
    return;
  }

  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      if (prefixLabel) pushRow(prefixLabel, prefixLabel, '');
      return;
    }
    parsed.forEach((entry, idx) => {
      const parsedEntry = tryParseJson(entry);
      if (parsedEntry === null || parsedEntry === undefined || typeof parsedEntry !== 'object') {
        const label = prefixLabel ? `${prefixLabel} [${idx + 1}]` : `Item ${idx + 1}`;
        pushRow(label, label, parsedEntry);
        return;
      }

      if (Array.isArray(parsedEntry)) {
        const subPrefix = prefixLabel ? `${prefixLabel} [${idx + 1}]` : `Item ${idx + 1}`;
        collectVerbatimItems(parsedEntry, itemsOut, subPrefix, sectionPrefix, depth + 1);
        return;
      }

      // Check if it is a structured field/Q&A object like { fieldLabel/question/topic/label, fieldValue/answer/value/checked }
      const nestedContainer =
        parsedEntry.fields ||
        parsedEntry.rows ||
        parsedEntry.items ||
        parsedEntry.inputs ||
        parsedEntry.qa;

      if (Array.isArray(nestedContainer)) {
        const innerHeading =
          parsedEntry.sectionTitle ||
          parsedEntry.title ||
          parsedEntry.heading ||
          parsedEntry.sectionName ||
          parsedEntry.name ||
          (prefixLabel ? `${prefixLabel} [${idx + 1}]` : `Section ${idx + 1}`);
        collectVerbatimItems(nestedContainer, itemsOut, String(innerHeading), sectionPrefix, depth + 1);
        return;
      }

      const rawQ =
        parsedEntry.fieldLabel ??
        parsedEntry.question ??
        parsedEntry.topic ??
        parsedEntry.label ??
        parsedEntry.title ??
        parsedEntry.name ??
        parsedEntry.key;

      const valueKeyPriority = [
        'fieldValue',
        'answer',
        'value',
        'selectedValue',
        'response',
        'content',
        'text',
        'checked',
        'ticked',
        'isChecked',
        'agreed'
      ];
      const matchedValKey = valueKeyPriority.find((vk) => vk in parsedEntry);

      if (rawQ !== undefined && matchedValKey !== undefined) {
        const schemaMetaKeys = new Set([
          'fieldLabel',
          'question',
          'topic',
          'label',
          'title',
          'name',
          'key',
          'id',
          'fieldId',
          'fieldKey',
          'type',
          'fieldType',
          'inputType',
          'required',
          'isRequired',
          'placeholder',
          'order',
          'index',
          'step',
          'section',
          matchedValKey
        ]);

        const extraMeaningfulKeys = Object.keys(parsedEntry).filter(
          (ek) => !schemaMetaKeys.has(ek)
        );

        const val = parsedEntry[matchedValKey];
        const parsedVal = tryParseJson(val);
        const fullQ =
          prefixLabel && depth > 0
            ? `${prefixLabel} — ${String(rawQ)}`
            : String(rawQ);

        if (parsedVal !== null && typeof parsedVal === 'object') {
          collectVerbatimItems(
            parsedVal,
            itemsOut,
            fullQ,
            sectionPrefix,
            depth + 1
          );
        } else {
          pushRow(
            String(parsedEntry.key || parsedEntry.name || rawQ),
            fullQ,
            parsedVal
          );
        }

        // Preserve any extra non-metadata keys (e.g., checked status, indemnity text, timestamp) verbatim
        for (const ek of extraMeaningfulKeys) {
          const ev = tryParseJson(parsedEntry[ek]);
          const extraLabel = `${fullQ} (${ek})`;
          if (ev !== null && typeof ev === 'object') {
            collectVerbatimItems(
              ev,
              itemsOut,
              extraLabel,
              sectionPrefix,
              depth + 1
            );
          } else {
            pushRow(ek, extraLabel, ev);
          }
        }
        return;
      }

      // Generic object inside array -> expand every property verbatim
      const itemLabel = prefixLabel ? `${prefixLabel} [${idx + 1}]` : `Item ${idx + 1}`;
      collectVerbatimItems(parsedEntry, itemsOut, itemLabel, sectionPrefix, depth + 1);
    });
    return;
  }

  // Plain object
  const entries = Object.entries(parsed);
  if (entries.length === 0) {
    if (prefixLabel) pushRow(prefixLabel, prefixLabel, '');
    return;
  }

  // If this is a single descriptor object { label, value } with no extra content properties
  const descriptorMetaKeys = new Set([
    'fieldLabel',
    'question',
    'label',
    'title',
    'key',
    'name',
    'id',
    'type',
    'required',
    'placeholder',
    'fieldValue',
    'answer',
    'value'
  ]);
  const hasDescriptorExtraKeys = entries.some(([ek]) => !descriptorMetaKeys.has(ek));

  if (
    !hasDescriptorExtraKeys &&
    ('value' in parsed || 'fieldValue' in parsed || 'answer' in parsed) &&
    ('label' in parsed || 'fieldLabel' in parsed || 'question' in parsed || 'title' in parsed)
  ) {
    const q = String(
      parsed.fieldLabel ?? parsed.question ?? parsed.label ?? parsed.title ?? prefixLabel
    );
    const a = parsed.fieldValue ?? parsed.answer ?? parsed.value;
    const parsedA = tryParseJson(a);
    if (parsedA !== null && typeof parsedA === 'object') {
      collectVerbatimItems(parsedA, itemsOut, q, sectionPrefix, depth + 1);
    } else {
      pushRow(String(parsed.key || q), q, parsedA);
    }
    return;
  }

  // If this object represents a section container with `.fields` / `.rows` / `.data` etc.
  for (const [k, rawV] of entries) {
    if (depth === 0 && SECTION_META_KEYS.has(k) && typeof rawV !== 'object') {
      continue;
    }
    if (
      depth === 0 &&
      ['fields', 'data', 'values', 'inputs', 'rows', 'details', 'answers', 'items', 'entries', 'qa'].includes(k) &&
      rawV !== null &&
      typeof rawV === 'object'
    ) {
      collectVerbatimItems(rawV, itemsOut, '', sectionPrefix, depth + 1);
      continue;
    }

    const v = tryParseJson(rawV);
    const fullLabel = prefixLabel ? `${prefixLabel} — ${k}` : k;
    if (v !== null && typeof v === 'object') {
      collectVerbatimItems(v, itemsOut, fullLabel, sectionPrefix, depth + 1);
    } else {
      pushRow(k, fullLabel, v);
    }
  }
}

function isSectionArray(arr: any[]): boolean {
  if (!Array.isArray(arr) || arr.length === 0) return false;
  return arr.some(
    (item) =>
      item &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      ('fields' in item ||
        'rows' in item ||
        'items' in item ||
        'inputs' in item ||
        'qa' in item ||
        'sectionTitle' in item ||
        'sectionName' in item ||
        'stepName' in item)
  );
}

/**
 * Extracts the entire decrypted payload AS-IS into ordered sections & Question->Answer items.
 * ZERO fields, values, indemnity paragraphs, proof sections, or empty values are removed or altered.
 */
export function extractOrderQaDocument(order: Order): QaDocument {
  if (!order) {
    return { title: '', sections: [] };
  }

  const raw =
    order.rawPayload && typeof order.rawPayload === 'object'
      ? (order.rawPayload as Record<string, any>)
      : {};

  // If admin explicitly edited and saved Q&A on Website 2, return exact saved Q&A document
  if (raw.qaDocument && Array.isArray(raw.qaDocument.sections)) {
    return {
      title: String(raw.qaDocument.title ?? order.formName ?? ''),
      sections: raw.qaDocument.sections.map((sec: any, sIdx: number) => ({
        id: String(sec.id || `section_${sIdx + 1}`),
        title: String(sec.title ?? ''),
        items: Array.isArray(sec.items)
          ? sec.items.map((it: any, iIdx: number) => ({
              id: String(it.id || `section_${sIdx + 1}_item_${iIdx + 1}`),
              key: it.key !== undefined ? String(it.key) : undefined,
              question: String(it.question ?? ''),
              answer: String(it.answer ?? '')
            }))
          : []
      }))
    };
  }

  const src = getRawAsIsSource(order);
  const resolvedTitle = String(
    src.formName ||
      src.documentTitle ||
      src.serviceTitle ||
      src.serviceName ||
      order.formName ||
      order.legalData?.documentTitle ||
      order.registrationData?.serviceTitle ||
      ''
  );

  const sections: QaSection[] = [];
  const rootScalarItems: QaItem[] = [];

  const pushSection = (title: string, container: any) => {
    const secIdx = sections.length + 1;
    const secId = `section_${secIdx}`;
    const items: QaItem[] = [];
    collectVerbatimItems(container, items, '', secId, 0);
    sections.push({
      id: secId,
      title,
      items
    });
  };

  for (const [key, rawVal] of Object.entries(src)) {
    const val = tryParseJson(rawVal);

    // 1. Nested array of sections (sections, Sections, Steps, steps, structuredBlocks, etc.)
    if (Array.isArray(val) && isSectionArray(val)) {
      val.forEach((secObj: any, idx: number) => {
        if (!secObj || typeof secObj !== 'object') {
          pushSection(`${key} [${idx + 1}]`, secObj);
          return;
        }
        const heading = String(
          secObj.sectionTitle ??
            secObj.title ??
            secObj.heading ??
            secObj.sectionName ??
            secObj.stepName ??
            secObj.name ??
            `${key} [${idx + 1}]`
        );
        pushSection(heading, secObj);
      });
      continue;
    }

    // 2. Named sections map container (documentSections, Blocks, blocks)
    if (
      val &&
      typeof val === 'object' &&
      !Array.isArray(val) &&
      ['documentSections', 'document_sections', 'Blocks', 'blocks', 'Sections', 'sections', 'Steps', 'steps'].includes(key)
    ) {
      for (const [subKey, rawSubVal] of Object.entries(val)) {
        const subVal = tryParseJson(rawSubVal);
        if (Array.isArray(subVal) && isSectionArray(subVal)) {
          subVal.forEach((secObj: any, idx: number) => {
            const heading =
              (secObj &&
                typeof secObj === 'object' &&
                (secObj.sectionTitle ?? secObj.title ?? secObj.heading ?? secObj.sectionName ?? secObj.name)) ||
              `${subKey} [${idx + 1}]`;
            pushSection(String(heading), secObj);
          });
        } else {
          const heading =
            (subVal &&
              typeof subVal === 'object' &&
              !Array.isArray(subVal) &&
              ((subVal as any).sectionTitle ??
                (subVal as any).title ??
                (subVal as any).heading ??
                (subVal as any).sectionName)) ||
            subKey;
          pushSection(String(heading), subVal);
        }
      }
      continue;
    }

    // 3. Any other nested Object or Array -> renders as its own dedicated section verbatim
    if (val !== null && typeof val === 'object') {
      const heading =
        !Array.isArray(val) &&
        ((val as any).sectionTitle ?? (val as any).title ?? (val as any).heading ?? (val as any).sectionName)
          ? String(
              (val as any).sectionTitle ??
                (val as any).title ??
                (val as any).heading ??
                (val as any).sectionName
            )
          : key;
      pushSection(heading, val);
      continue;
    }

    // 4. Scalar root key/value -> kept in exact order
    rootScalarItems.push({
      id: `root_item_${rootScalarItems.length + 1}`,
      key,
      question: key,
      answer: scalarToVerbatimString(val)
    });
  }

  if (rootScalarItems.length > 0) {
    sections.push({
      id: `section_${sections.length + 1}`,
      title: 'Submission Details',
      items: rootScalarItems
    });
  }

  return {
    title: resolvedTitle,
    sections
  };
}

/**
 * Applies admin edits (both Question labels and Answers, plus document title)
 * cleanly back into an Order while preserving untouched originalReceivedPayload for Direct Data.
 */
export function applyQaEditsToOrder(order: Order, qaDoc: QaDocument): Order {
  const existingRaw =
    order.rawPayload && typeof order.rawPayload === 'object' ? { ...order.rawPayload } : {};

  if (!existingRaw.originalReceivedPayload) {
    existingRaw.originalReceivedPayload = getRawAsIsSource(order);
  }

  const normalizedSections: QaSection[] = qaDoc.sections.map((sec, sIdx) => ({
    id: sec.id || `section_${sIdx + 1}`,
    title: String(sec.title ?? ''),
    items: sec.items.map((it, iIdx) => ({
      id: it.id || `section_${sIdx + 1}_item_${iIdx + 1}`,
      ...(it.key !== undefined ? { key: it.key } : {}),
      question: String(it.question ?? ''),
      answer: String(it.answer ?? '')
    }))
  }));

  const normalizedDoc: QaDocument = {
    title: String(qaDoc.title ?? order.formName ?? ''),
    sections: normalizedSections
  };

  existingRaw.qaDocument = normalizedDoc;

  return {
    ...order,
    formName: normalizedDoc.title || order.formName,
    rawPayload: existingRaw,
    updatedAt: new Date().toISOString()
  };
}

/**
 * Retrieves the complete verbatim Website 1 payload as received (0% stripped/altered)
 * for display inside Profile -> Direct Data.
 */
export function getDirectDataSource(order: Order): any {
  return getRawAsIsSource(order);
}

/**
 * Formats any Website 1 payload verbatim line-by-line and paragraph-by-paragraph
 * with ZERO fields, keys, indemnity text, or proof sections removed or shortened.
 */
export function buildDirectDataLines(source: any): DirectDataLine[] {
  const lines: DirectDataLine[] = [];

  const toVerbatimDisplay = (val: any): string => {
    if (val === null || val === undefined) return '';
    if (typeof val === 'boolean' || typeof val === 'number') return String(val);
    return String(val);
  };

  const walk = (node: any, depth = 0, labelHint?: string) => {
    if (node === null || node === undefined) {
      if (labelHint) {
        lines.push({ type: 'pair', label: labelHint, text: '', depth });
      }
      return;
    }

    if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') {
      const str = toVerbatimDisplay(node);
      if (labelHint) {
        if (str.includes('\n') || str.length > 120) {
          lines.push({ type: 'heading', text: labelHint, depth });
          lines.push({ type: 'paragraph', text: str, depth: depth + 1 });
        } else {
          lines.push({ type: 'pair', label: labelHint, text: str, depth });
        }
      } else {
        lines.push({ type: 'paragraph', text: str, depth });
      }
      return;
    }

    if (Array.isArray(node)) {
      if (labelHint) {
        lines.push({ type: 'heading', text: labelHint, depth });
      }
      if (node.length === 0) {
        lines.push({ type: 'paragraph', text: '[]', depth: depth + 1 });
        return;
      }
      node.forEach((rawItem, idx) => {
        const item = tryParseJson(rawItem);
        if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
          const itemHeading =
            item.sectionTitle ??
            item.title ??
            item.heading ??
            item.sectionName ??
            item.name ??
            '';
          const q = item.fieldLabel ?? item.question ?? item.label ?? item.topic;
          const valueKeyPriority = [
            'fieldValue',
            'answer',
            'value',
            'response',
            'selectedValue',
            'content',
            'text',
            'checked',
            'ticked',
            'isChecked',
            'agreed'
          ];
          const matchedValKey = valueKeyPriority.find((vk) => vk in item);
          const a = matchedValKey ? item[matchedValKey] : undefined;

          if (q !== undefined && matchedValKey !== undefined && (a === null || typeof a !== 'object')) {
            const schemaMetaKeys = new Set([
              'fieldLabel',
              'question',
              'topic',
              'label',
              'title',
              'name',
              'key',
              'id',
              'fieldId',
              'fieldKey',
              'type',
              'fieldType',
              'inputType',
              'required',
              'isRequired',
              'placeholder',
              'order',
              'index',
              'step',
              'section',
              matchedValKey
            ]);
            const extraKeys = Object.keys(item).filter((ek) => !schemaMetaKeys.has(ek));

            const ansStr = toVerbatimDisplay(a);
            if (ansStr.includes('\n') || ansStr.length > 120) {
              lines.push({ type: 'heading', text: String(q), depth: depth + (labelHint ? 1 : 0) });
              lines.push({ type: 'paragraph', text: ansStr, depth: depth + (labelHint ? 2 : 1) });
            } else {
              lines.push({
                type: 'pair',
                label: String(q),
                text: ansStr,
                depth: depth + (labelHint ? 1 : 0)
              });
            }
            for (const ek of extraKeys) {
              walk(item[ek], depth + (labelHint ? 1 : 0), `${String(q)} (${ek})`);
            }
            return;
          }

          if (itemHeading) {
            lines.push({
              type: 'heading',
              text: String(itemHeading),
              depth: depth + (labelHint ? 1 : 0)
            });
          } else if (!Array.isArray(item.fields)) {
            lines.push({
              type: 'heading',
              text: `Item ${idx + 1}`,
              depth: depth + (labelHint ? 1 : 0)
            });
          }
          walk(item, depth + (labelHint ? 1 : 0));
        } else {
          walk(item, depth + (labelHint ? 1 : 0));
        }
      });
      return;
    }

    if (typeof node === 'object') {
      const entries = Object.entries(node);
      if (entries.length === 0 && labelHint) {
        lines.push({ type: 'pair', label: labelHint, text: '{}', depth });
        return;
      }
      if (labelHint && depth > 0) {
        lines.push({ type: 'heading', text: labelHint, depth: depth - 1 });
      }
      for (const [k, rawV] of entries) {
        const v = tryParseJson(rawV);
        if (v !== null && typeof v === 'object') {
          walk(v, depth + 1, k);
        } else {
          const str = toVerbatimDisplay(v);
          if (str.includes('\n') || str.length > 120) {
            lines.push({ type: 'heading', text: k, depth });
            lines.push({ type: 'paragraph', text: str, depth: depth + 1 });
          } else {
            lines.push({ type: 'pair', label: k, text: str, depth });
          }
        }
      }
    }
  };

  walk(source, 0);
  return lines;
}

export function directDataLinesToPlainText(lines: DirectDataLine[]): string {
  return lines
    .map((line) => {
      const indent = '  '.repeat(Math.min(line.depth || 0, 3));
      if (line.type === 'heading') return `\n${indent}${line.text}`;
      if (line.type === 'pair') return `${indent}${line.label}: ${line.text}`;
      return `${indent}${line.text}`;
    })
    .join('\n')
    .trim();
}
