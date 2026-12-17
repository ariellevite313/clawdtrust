// CHEMIN: src/main/java/app/HashSha256.java
// ATTENDU: rien
@WebServlet("/HashSha256")
public class HashSha256 extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
  }
}
