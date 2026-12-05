/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Order View — Replicates Website 1's exact Form UI, visual styling, section sequence,
 * conditional branching, and field layouts in clean read-only mode.
 */

import React, { useMemo } from 'react';
import { Order } from '../types';
import { hydrateOrderToW1State } from './w1/orderFormAdapter';
import { W1OrderFormRenderer } from './w1/W1OrderFormRenderer';

interface SubmittedFormDetailsViewProps {
  order: Order;
}

const NOOP = () => {};

export const SubmittedFormDetailsView: React.FC<SubmittedFormDetailsViewProps> = ({
  order,
}) => {
  const w1State = useMemo(() => hydrateOrderToW1State(order), [order]);

  return (
    <div className="no-print">
      <W1OrderFormRenderer
        state={w1State}
        mode="view"
        onChange={NOOP}
        orderId={order.id}
      />
    </div>
  );
};
