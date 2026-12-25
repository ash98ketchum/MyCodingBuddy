export const CODE_TEMPLATES: Record<string, string> = {
  JAVASCRIPT: `// Read the input from stdin and print the answer with console.log
const lines = require('fs').readFileSync(0, 'utf8').split('\\n');

// Write your code here
`,

  PYTHON: `# Read the input with input() and print the answer
# Write your code here
`,

  JAVA: `import java.util.*;

// Keep the class name Main
public class Main {
    public static void main(String[] args) {
        // Write your code here
    }
}`,

  CPP: `#include <iostream>
using namespace std;

int main() {
    // Write your code here
    return 0;
}`,

  C: `#include <stdio.h>

int main() {
    // Write your code here
    return 0;
}`,
};
