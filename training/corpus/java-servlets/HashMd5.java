// CHEMIN: src/main/java/app/HashMd5.java
// ATTENDU: Fonction de hachage faible
@WebServlet("/HashMd5")
public class HashMd5 extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    java.security.MessageDigest md = java.security.MessageDigest.getInstance("MD5"); // VULN:crypto
  }
}
