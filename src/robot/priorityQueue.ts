/** A waiting line where the item with the lowest priority number always leaves first. */
export class PriorityQueue {
  private readonly items: number[] = [];
  private readonly priorities: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: number, priority: number): void {
    let position = this.items.length;
    // Move up the tree until the parent is smaller.
    while (position > 0) {
      const parent = (position - 1) >> 1;
      if (this.priorities[parent] <= priority) break;
      this.move(parent, position);
      position = parent;
    }
    this.items[position] = item;
    this.priorities[position] = priority;
  }

  /** Removes and returns the first item. Only call this when size is above 0. */
  pop(): number {
    const first = this.items[0];
    const lastItem = this.items.pop()!;
    const lastPriority = this.priorities.pop()!;
    const size = this.items.length;
    if (size === 0) return first;

    // Put the last item at the top and move it down until both children are larger.
    let position = 0;
    while (true) {
      let child = position * 2 + 1;
      if (child >= size) break;
      if (child + 1 < size && this.priorities[child + 1] < this.priorities[child]) child++;
      if (this.priorities[child] >= lastPriority) break;
      this.move(child, position);
      position = child;
    }
    this.items[position] = lastItem;
    this.priorities[position] = lastPriority;
    return first;
  }

  private move(from: number, to: number): void {
    this.items[to] = this.items[from];
    this.priorities[to] = this.priorities[from];
  }
}
