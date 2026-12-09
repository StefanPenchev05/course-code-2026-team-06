package domain

import "testing"

func TestRecognizableDocumentBoundary(t *testing.T) {
	for _, b := range []string{"", "%PDF-1.4\n", "ordinary file renamed.pdf", "%PDF-this is not a document"} {
		if ValidatePDF([]byte(b)) == nil {
			t.Fatal("invalid PDF accepted")
		}
	}
	if ValidatePDF([]byte("%PDF-1.4\n1 0 obj\ntruncated")) != nil {
		t.Fatal("recognizable corrupted document must allow review")
	}
}
