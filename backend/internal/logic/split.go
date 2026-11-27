package logic

import "sort"

// EqualShares chia đều amount cho n người, làm tròn xuống 1.000đ, phần dư dồn cho người trả.
// Trả về map userID -> số tiền phải chịu.
func EqualShares(amount int64, users []uint, payer uint) map[uint]int64 {
	out := map[uint]int64{}
	n := int64(len(users))
	if n == 0 {
		return out
	}
	each := (amount / n) / 1000 * 1000
	var sum int64
	payerIn := false
	for _, u := range users {
		if u == payer {
			payerIn = true
			continue
		}
		out[u] = each
		sum += each
	}
	if payerIn {
		out[payer] = amount - sum
	} else {
		// Người trả không nằm trong danh sách chia: dồn phần dư cho người đầu tiên.
		out[users[0]] += amount - sum
	}
	return out
}

type Transfer struct {
	From   uint  `json:"from"`
	To     uint  `json:"to"`
	Amount int64 `json:"amount"`
}

// MinTransfers: thuật toán tham lam ghép người nợ nhiều nhất với người được nợ nhiều nhất.
func MinTransfers(balances map[uint]int64) []Transfer {
	type entry struct {
		id  uint
		amt int64
	}
	var debtors, creditors []entry
	for id, b := range balances {
		if b < 0 {
			debtors = append(debtors, entry{id, -b})
		} else if b > 0 {
			creditors = append(creditors, entry{id, b})
		}
	}
	var out []Transfer
	for len(debtors) > 0 && len(creditors) > 0 {
		sort.Slice(debtors, func(i, j int) bool {
			if debtors[i].amt != debtors[j].amt {
				return debtors[i].amt > debtors[j].amt
			}
			return debtors[i].id < debtors[j].id
		})
		sort.Slice(creditors, func(i, j int) bool {
			if creditors[i].amt != creditors[j].amt {
				return creditors[i].amt > creditors[j].amt
			}
			return creditors[i].id < creditors[j].id
		})
		d, c := &debtors[0], &creditors[0]
		x := d.amt
		if c.amt < x {
			x = c.amt
		}
		out = append(out, Transfer{From: d.id, To: c.id, Amount: x})
		d.amt -= x
		c.amt -= x
		if d.amt == 0 {
			debtors = debtors[1:]
		}
		if c.amt == 0 {
			creditors = creditors[1:]
		}
	}
	return out
}
