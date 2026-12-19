/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Typed Frontend Wrapper for Order Category, Sub-Category, and Form vs Request Classification
 */

import { Order, OrderCategory, RegistrationSubCategory } from '../types';
import {
  classifyOrderCategoryAndSubCategory,
  classifySubmissionKind,
  extractShowStatus,
  normalizeRegistrationSubCategory
} from '../../api/_orderClassification.js';

export interface OrderClassificationResult {
  category: OrderCategory;
  subCategory?: RegistrationSubCategory | string;
  submissionKind: 'form' | 'request';
}

export function classifyOrder(order: Partial<Order>): OrderClassificationResult {
  const { category, subCategory } = classifyOrderCategoryAndSubCategory(order);
  const submissionKind = classifySubmissionKind(order);
  return {
    category: category === 'registration' ? 'registration' : 'legal',
    subCategory,
    submissionKind
  };
}

export {
  classifyOrderCategoryAndSubCategory,
  classifySubmissionKind,
  extractShowStatus,
  normalizeRegistrationSubCategory
};
